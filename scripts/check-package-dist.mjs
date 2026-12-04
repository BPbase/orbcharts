#!/usr/bin/env node
// 發佈前檢查套件的 dist 是否完整（由各套件的 prepublishOnly 呼叫，工作目錄為套件目錄）
// - package.json 的 main / module / types 與 exports 指向的檔案都存在
// - 型別入口（types）不是空殼：入口中每個相對路徑的 export / import 都要能對應到實際存在的 .d.ts
//   （vite-plugin-dts 宣告檔產生失敗時，只會留下 insertTypesEntry 產生的 `export * from '../index'`，
//     指向不存在的檔案，TypeScript 使用者 import 時會找不到任何匯出）
// - 型別檔數量不少於 package.json 的 orbchartsDistCheck.minDtsFiles（可選）
import { readFileSync, existsSync, readdirSync, statSync } from 'node:fs'
import { join, dirname, resolve } from 'node:path'

const cwd = process.cwd()
const pkg = JSON.parse(readFileSync(join(cwd, 'package.json'), 'utf8'))
const errors = []

// 1. 入口檔案存在
for (const field of ['main', 'module', 'types']) {
  if (pkg[field] && !existsSync(join(cwd, pkg[field]))) {
    errors.push(`${field} 指向的檔案不存在：${pkg[field]}`)
  }
}

// 1-2. exports 中指向具體檔案的路徑都存在（略過含 * 的路徑樣式）
function collectExportPaths (value, paths = []) {
  if (typeof value === 'string') {
    if (!value.includes('*')) paths.push(value)
  } else if (value && typeof value === 'object') {
    Object.values(value).forEach(child => collectExportPaths(child, paths))
  }
  return paths
}
for (const path of collectExportPaths(pkg.exports)) {
  if (!existsSync(join(cwd, path))) {
    errors.push(`exports 指向的檔案不存在：${path}`)
  }
}

// 2. 型別入口的相對路徑都能解析到 .d.ts（遞迴檢查 re-export 的檔案）
function resolveDts (fromFile, specifier) {
  const base = resolve(dirname(fromFile), specifier)
  const candidates = [`${base}.d.ts`, join(base, 'index.d.ts')]
  if (base.endsWith('.js')) candidates.unshift(base.replace(/\.js$/, '.d.ts'))
  return candidates.find(file => existsSync(file)) ?? null
}

const visited = new Set()
function checkDts (file) {
  if (visited.has(file)) return
  visited.add(file)
  const content = readFileSync(file, 'utf8')
  const specifiers = [...content.matchAll(/(?:from|import)\s*\(?\s*['"](\.{1,2}\/[^'"]+)['"]/g)].map(m => m[1])
  for (const specifier of specifiers) {
    const target = resolveDts(file, specifier)
    if (!target) {
      errors.push(`${file.replace(cwd + '/', '')} 引用的 '${specifier}' 找不到對應的 .d.ts`)
    } else {
      checkDts(target)
    }
  }
}

if (pkg.types && existsSync(join(cwd, pkg.types))) {
  checkDts(join(cwd, pkg.types))
}

// 3. 型別檔數量
function countDts (dir) {
  if (!existsSync(dir)) return 0
  return readdirSync(dir).reduce((count, name) => {
    const path = join(dir, name)
    if (statSync(path).isDirectory()) return count + countDts(path)
    return count + (name.endsWith('.d.ts') ? 1 : 0)
  }, 0)
}
const minDtsFiles = pkg.orbchartsDistCheck?.minDtsFiles ?? 1
const dtsCount = countDts(join(cwd, 'dist'))
if (dtsCount < minDtsFiles) {
  errors.push(`dist 中的 .d.ts 只有 ${dtsCount} 個，少於預期的 ${minDtsFiles} 個`)
}

if (errors.length) {
  console.error(`\n[check-package-dist] ${pkg.name}@${pkg.version} 的 dist 不完整，已中止發佈：`)
  errors.slice(0, 20).forEach(error => console.error(`  - ${error}`))
  console.error('\n請在套件目錄刪除 dist 後重新執行 pnpm build，並確認建置過程沒有型別錯誤。\n')
  process.exit(1)
}

console.log(`[check-package-dist] ${pkg.name}@${pkg.version}：dist 檢查通過（${dtsCount} 個 .d.ts、型別入口引用的檔案 ${visited.size} 個）`)
