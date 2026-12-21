import assert from 'node:assert/strict'
import test from 'node:test'
import { nearestProgress, phaseAt, rippleWeights, tau, visibleSamples } from '../public/prototypes/field-signals/terrain.js'

test('裁掉畫布外的整列，保留穿越兩側邊界的線段和漣漪可能進入的列', () => {
  const matrix = { a: 1000, b: 0, c: 0, d: 1000, e: 400, f: 300 }
  const range = y => visibleSamples(y, matrix, 800, 600, 1.2)
  assert.equal(range(-.5), null)
  assert.equal(range(.5), null)
  assert.ok(range(.4))
  assert.equal(visibleSamples(.4, matrix, 800, 600, 0), null)
  const { first, last } = range(0)
  assert.ok(first > 0 && last < 310)
  assert.ok((first / 310 - .5) * 2.7 <= -.4)
  assert.ok((last / 310 - .5) * 2.7 >= .4)
})

test('斜向投影的裁切範圍涵蓋手機與桌面上可見的波峰和波谷', () => {
  for (const [width, height] of [[920, 870], [1900, 1432], [1267, 825]]) {
    const s = 2 * Math.min(width * .5, height * .66)
    const m = { a: .96*s, b: -.25*s, c: .36*s, d: .62*s, e: 1.06*width, f: 1.06*height }
    let total = 0
    for (let row = -132; row <= 132; row++) {
      const y = row / 112
      const range = visibleSamples(y, m, width, height, 1.2)
      if (range) total += range.last - range.first + 1
      for (let k = 0; k <= 310; k++) {
        const x = (k / 310 - .5) * 2.7
        for (const offset of [-.09, 0, .02]) {
          const u = m.a*x + m.c*(y + offset) + m.e
          const v = m.b*x + m.d*(y + offset) + m.f
          if (u >= 0 && u <= width && v >= 0 && v <= height) {
            assert.ok(range && range.first <= k && k <= range.last)
          }
        }
      }
    }
    assert.ok(total > 0 && total < 265 * 311 / 2)
  }
})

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
