#!/usr/bin/env node
// 量測使用者打包後的體積：以 esbuild（minify、tree-shaking）打包幾種常見的引入方式，
// 依賴（d3、rxjs）也一併打包，模擬使用者的 bundler 結果。執行前需先建置三個套件。
// 用法：node scripts/measure-bundle-size.mjs
import { createRequire } from 'node:module'
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { gzipSync } from 'node:zlib'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const require = createRequire(join(root, 'packages/@orbcharts/plugin-basic/package.json'))
const esbuild = require(require.resolve('esbuild', { paths: [require.resolve('vite')] }))

const cases = {
  'GridPlot（長條圖）': `
    import { orionSpur } from '@orbcharts/theme-basic'
    import { OrbCharts } from '@orbcharts/core'
    import { GridPlot } from '@orbcharts/plugin-basic'
    new OrbCharts(document.body, { theme: orionSpur, data: [], plugins: [new GridPlot({ Bar: {} })] })
  `,
  'PartitionPlot（圓餅圖）': `
    import { orionSpur } from '@orbcharts/theme-basic'
    import { OrbCharts } from '@orbcharts/core'
    import { PartitionPlot } from '@orbcharts/plugin-basic'
    new OrbCharts(document.body, { theme: orionSpur, data: [], plugins: [new PartitionPlot({ Pie: {} })] })
  `,
  'GridPlot + Tooltip + Legend': `
    import { orionSpur } from '@orbcharts/theme-basic'
    import { OrbCharts } from '@orbcharts/core'
    import { GridPlot, Tooltip, Legend } from '@orbcharts/plugin-basic'
    new OrbCharts(document.body, { theme: orionSpur, data: [], plugins: [new GridPlot({ Bar: {} }), new Tooltip(), new Legend()] })
  `,
  '全部（orbcharts 整合套件）': `
    import * as orbcharts from 'orbcharts'
    window.orbcharts = orbcharts
  `
}

const dir = mkdtempSync(join(tmpdir(), 'orbcharts-size-'))
const rows = []
try {
  for (const [name, code] of Object.entries(cases)) {
    const entry = join(dir, 'entry.js')
    writeFileSync(entry, code)
    const result = await esbuild.build({
      entryPoints: [entry],
      bundle: true,
      minify: true,
      format: 'esm',
      write: false,
      platform: 'browser',
      // 解析 workspace 中的套件（使用各套件 package.json 的 exports / module）
      nodePaths: [join(root, 'demo/node_modules'), join(root, 'packages/@orbcharts/plugin-basic/node_modules')],
      logLevel: 'error'
    })
    const output = result.outputFiles[0].contents
    rows.push({ name, min: output.length, gzip: gzipSync(output).length })
  }
} finally {
  rmSync(dir, { recursive: true, force: true })
}

const kb = n => `${(n / 1024).toFixed(1)} KB`
console.log('| 引入方式 | minified | gzip |')
console.log('|---|---|---|')
rows.forEach(row => console.log(`| ${row.name} | ${kb(row.min)} | ${kb(row.gzip)} |`))
