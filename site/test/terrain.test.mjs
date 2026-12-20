import assert from 'node:assert/strict'
import test from 'node:test'
import { nearestProgress, phaseAt, rippleWeights, tau } from '../public/prototypes/field-signals/terrain.js'

test('環狀漣漪由內向外傳播，快取的係數保留波幅與週期', () => {
  const height = (radius, angle) => {
    const { sin, cos } = rippleWeights(radius, .0042)
    return 1.2 * (sin * Math.sin(angle) + cos * Math.cos(angle))
  }
  const crest = .3 * 11 + tau / 4
  assert.ok(Math.abs(height(.3, crest) - .0042 * 1.2) < 1e-12)
  assert.ok(height(.45, crest) < height(.3, crest))
  assert.ok(Math.abs(height(.45, crest + .15 * 11) - height(.3, crest)) < 1e-12)
  assert.ok(Math.abs(height(.3, crest + tau) - height(.3, crest)) < 1e-12)
})

test('在畫面座標上找橢圓弧的最近點，保留沿軌道的位置', () => {
  const arc = t => ({ x: 310 + 480 * Math.cos(t), y: 90 + 180 * Math.sin(t) })
  const t = .376
  const cursor = {
    x: arc(t).x + 18 * Math.cos(t),
    y: arc(t).y + 48 * Math.sin(t),
  }
  assert.ok(Math.abs(nearestProgress(arc, cursor) - t) < .0001)
})

test('限制在可見弧段內，處理端點及縮至一點的軌道', () => {
  const segment = t => ({ x: t * 100, y: 0 })
  assert.equal(nearestProgress(segment, { x: -20, y: 10 }), 0)
  assert.equal(nearestProgress(segment, { x: 130, y: 5 }), 1)
  assert.equal(nearestProgress(() => segment(0), { x: 130, y: 5 }), 0)
})

test('往返兩個方向都從跟隨結束的位置繼續，不跳到另一端', () => {
  const progress = phase => .5 - .5 * Math.cos(phase * 2)
  for (const t of [0, .23, .5, .81, 1]) {
    const forward = phaseAt(t, .5)
    const backward = phaseAt(t, 2)
    assert.ok(Math.abs(progress(forward) - t) < 1e-10)
    assert.ok(Math.abs(progress(backward) - t) < 1e-10)
    if (t > 0 && t < 1) {
      assert.ok(progress(forward + .001) > t)
      assert.ok(progress(backward + .001) < t)
    }
  }
})
