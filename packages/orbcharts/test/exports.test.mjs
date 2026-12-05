import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import test from 'node:test'
import * as core from '@orbcharts/core'
import * as themes from '@orbcharts/theme-basic'
import * as plugins from '@orbcharts/plugin-basic'
import * as esm from 'orbcharts'

test('ESM and UMD expose exactly the three standard modules', () => {
  const expected = { ...core, ...themes, ...plugins }
  const umd = createRequire(import.meta.url)('orbcharts')
  assert.deepEqual(Object.keys(umd).sort(), Object.keys(expected).sort())
  assert.deepEqual({ ...esm }, expected)
  assert.deepEqual(umd.orionSpur, themes.orionSpur)
})
