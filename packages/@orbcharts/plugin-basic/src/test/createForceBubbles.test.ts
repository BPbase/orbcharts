import { describe, expect, it, vi } from 'vitest'
import * as d3 from 'd3'
import { bubbleSimulation, createForceBubbles } from '../utils/createForceBubbles'

type Node = d3.SimulationNodeDatum & { id: string, radius: number }
const node = (id: string, x = 0): Node => ({ id, radius: 10, x, y: 0 })
const makeSimulation = () => bubbleSimulation<Node>(0.4, { collision: d3.forceCollide(10) }, 0.2)

describe('createForceBubbles', () => {
  it('套用衰減與碰撞，重建與銷毀時停止舊模擬並解除 tick', () => {
    const bubbles = createForceBubbles<Node>('hold')
    const first = bubbles.rebuild(makeSimulation)
    const stop = vi.spyOn(first, 'stop')
    const tick = vi.fn()
    const nodes = [node('a'), node('b', 1)]
    bubbles.update(nodes, tick, 1)
    expect(first.nodes()).toBe(nodes)
    expect(first.velocityDecay()).toBeCloseTo(0.4)
    expect(first.alphaDecay()).toBe(0.2)
    expect(first.on('tick')).toBe(tick)
    first.tick(12)
    expect(Math.abs(nodes[1].x! - nodes[0].x!)).toBeGreaterThan(18)
    const second = bubbles.rebuild(makeSimulation)
    expect(stop).toHaveBeenCalled()
    expect(first.on('tick')).toBeUndefined()
    const stopSecond = vi.spyOn(second, 'stop')
    bubbles.destroy()
    expect(stopSecond).toHaveBeenCalled()
  })

  it('網路圖的多指拖曳在最後一指放開時降溫，移除節點或銷毀會解除固定', () => {
    const bubbles = createForceBubbles<Node>('hold')
    bubbles.rebuild(makeSimulation)
    const [a, b] = [node('a'), node('b')]
    bubbles.update([a, b], () => {}, 0.3)
    bubbles.drag('start', a, 0, 1, 2)
    bubbles.drag('start', b, 1, 4, 5)
    bubbles.drag('drag', a, 1, 10, 20)
    expect([a.fx, a.fy]).toEqual([10, 20])
    const rebuilt = bubbles.rebuild(makeSimulation)
    bubbles.update([a, b], () => {}, 0.3)
    expect(rebuilt.alphaTarget()).toBe(0.3)
    bubbles.drag('end', a, 1, 10, 20)
    expect(rebuilt.alphaTarget()).toBe(0.3)
    bubbles.update([a], () => {}, 0.3)
    expect([b.fx, b.fy, rebuilt.alphaTarget()]).toEqual([null, null, 0])
    bubbles.drag('start', a, 0, 9, 8)
    bubbles.destroy()
    bubbles.drag('drag', a, 0, 1, 1)
    expect([a.fx, a.fy]).toEqual([null, null])
  })

  it('分割圖在拖曳開始與結束時重新升溫', () => {
    const bubbles = createForceBubbles<Node>('reheat')
    const sim = bubbles.rebuild(makeSimulation)
    const a = node('a')
    bubbles.update([a], () => {}, 0.2)
    bubbles.drag('start', a, 0, 2, 3)
    expect(sim.alpha()).toBe(1)
    sim.alpha(0.2)
    bubbles.drag('end', a, 0, 2, 3)
    expect([a.fx, a.fy, sim.alpha(), sim.alphaTarget()]).toEqual([null, null, 1, 0])
    bubbles.destroy()
  })

  it('進出場可中斷，依 id 延續目前半徑，退出完成後移除', async () => {
    const bubbles = createForceBubbles<Node>('hold')
    const a = node('a')
    let radii: number[] = []
    const draw = (frames: { radius: number }[]) => { radii = frames.map(f => f.radius) }
    const radius = (n: Node) => n.radius
    bubbles.animateRadii([a], radius, 100, 0, draw)
    expect(radii).toEqual([0])
    bubbles.animateRadii([a], radius, 0, 0, draw)
    expect(radii).toEqual([10])
    bubbles.animateRadii([], radius, 0, 1000, draw)
    expect(radii).toEqual([10])
    bubbles.animateRadii([{ ...a, radius: 20 }], radius, 30, 0, draw)
    expect(radii).toEqual([10])
    await vi.waitFor(() => expect(radii).toEqual([20]))
    bubbles.animateRadii([], radius, 0, 30, draw)
    await vi.waitFor(() => expect(radii).toEqual([]))
    bubbles.destroy()
  })
})
