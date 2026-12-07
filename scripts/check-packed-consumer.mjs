// Run after building the packages. Test the deliverable, outside the workspace.
import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'

const dir = mkdtempSync(join(tmpdir(), 'orbcharts-consumer-'))
const scoped = readdirSync('packages/@orbcharts').map(name => '@orbcharts/' + name)
const packages = [...scoped, 'orbcharts']
const run = (command, args, cwd = dir) => execFileSync(command, args, { cwd, stdio: 'inherit' })
try {
  const dependencies = {}
  for (const name of packages) {
    const pkgDir = resolve('packages', name)
    const { version } = JSON.parse(readFileSync(join(pkgDir, 'package.json'), 'utf8'))
    run('pnpm', ['pack', '--pack-destination', dir], pkgDir)
    const archive = name.replace('@', '').replace('/', '-') + '-' + version + '.tgz'
    dependencies[name] = 'file:./' + archive
  }
  writeFileSync(join(dir, 'package.json'), JSON.stringify({ private: true, type: 'module', dependencies }))
  writeFileSync(join(dir, 'pnpm-workspace.yaml'), 'overrides: ' + JSON.stringify(dependencies))
  run('pnpm', ['install', '--ignore-scripts', '--no-frozen-lockfile'])
  if (process.argv.includes('--audit')) run('pnpm', ['audit', '--prod'])
  writeFileSync(join(dir, 'check.mjs'), `
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
const require = createRequire(import.meta.url)
for (const name of ${JSON.stringify(packages)}) {
  const esm = await import(name)
  const cjs = require(name)
  assert.ok(Object.keys(esm).length, name)
  assert.deepEqual(Object.keys(cjs).sort(), Object.keys(esm).sort(), name)
  for (const key of Object.keys(esm)) assert.equal(typeof cjs[key], typeof esm[key], name + ':' + key)
}
`)
  run('node', ['check.mjs'])
  writeFileSync(join(dir, 'check.ts'), `
import { OrbCharts, GridPlot, pulsar } from 'orbcharts'
import { FlowPlot } from '@orbcharts/plugin-flow'
import { SetPlot } from '@orbcharts/plugin-set'
import { WordCloudPlot } from '@orbcharts/plugin-wordcloud'
import { ScatterPlotWithHexbin } from '@orbcharts/plugin-density'
new OrbCharts(document.createElement('div'), { theme: pulsar, plugins: [
  new GridPlot({ Bar: { groupLayout: 'compact' } }), new FlowPlot(), new SetPlot(), new WordCloudPlot(), new ScatterPlotWithHexbin(),
] })
// @ts-expect-error Invalid layouts must be rejected by the public types.
new GridPlot({ Bar: { groupLayout: 'invalid' } })
`)
  for (const [resolution, module] of [['Bundler', 'ESNext'], ['NodeNext', 'NodeNext']]) {
    run(resolve('site/node_modules/.bin/tsc'), ['--noEmit', '--strict', '--target', 'ES2022',
      '--moduleResolution', resolution, '--module', module, 'check.ts'])
  }
} finally {
  rmSync(dir, { recursive: true, force: true })
}
