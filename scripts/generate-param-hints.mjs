#!/usr/bin/env node
/**
 * 產生遊樂場的參數提示對照表（site/lib/playground/param-hints.generated.json）
 *
 * 來源為套件 dist 的型別宣告檔（.d.ts），需先建置 @orbcharts/core 與 @orbcharts/plugin-basic：
 * - Plugin 參數：plugins/<Plugin>/types.d.ts 的 <Plugin>PluginParams
 * - Layer 參數：<Plugin>AllLayerParams 中以 Layer 名稱為 key 的介面
 * - Encoding、Theme：core 的 Encoding、Theme
 * 每個欄位記錄型別文字（type）、展開後的型別（expanded，型別為別名時）、字串常數選項（options）與說明（doc）。
 *
 * 用法：
 *   node scripts/generate-param-hints.mjs          產生對照表
 *   node scripts/generate-param-hints.mjs --check  檢查對照表是否最新，以及預設參數是否都有型別（CI 使用）
 */
import { createRequire } from 'node:module'
import { readFileSync, writeFileSync, existsSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const CORE_DIR = join(ROOT, 'packages/@orbcharts/core')
const PLUGIN_DIR = join(ROOT, 'packages/@orbcharts/plugin-basic')
const OUTPUT = join(ROOT, 'site/lib/playground/param-hints.generated.json')
const PLUGIN_NAMES = [
  'GridPlot', 'PartitionPlot', 'ScatterPlot', 'NetworkPlot', 'HierarchyPlot', 'RacingPlot',
  'RankPlot', 'RangePlot', 'Legend', 'Tooltip', 'MatrixPlot', 'DistributionPlot', 'OrbitPlot',
  'PolarPlot', 'TimelinePlot'
]
// 獨立 plugin module 的額外 Plugin 來源
const EXTRA_PLUGINS = [
  { name: 'SetPlot', packageDir: join(ROOT, 'packages/@orbcharts/plugin-set') },
  { name: 'FlowPlot', packageDir: join(ROOT, 'packages/@orbcharts/plugin-flow') },
  { name: 'WordCloudPlot', packageDir: join(ROOT, 'packages/@orbcharts/plugin-wordcloud') },
  { name: 'ScatterPlotWithHexbin', packageDir: join(ROOT, 'packages/@orbcharts/plugin-density') }
]

const require = createRequire(join(PLUGIN_DIR, 'package.json'))
const ts = require('typescript')

const isCheck = process.argv.includes('--check')

// ---- 讀取型別 ----

const pluginEntries = [
  ...PLUGIN_NAMES.map(name => ({ name, packageDir: PLUGIN_DIR })),
  ...EXTRA_PLUGINS
]
const pluginTypesFile = ({ name, packageDir }) => join(packageDir, `dist/src/plugins/${name}/types.d.ts`)
const coreTypesFile = name => join(CORE_DIR, `dist/src/types/${name}.d.ts`)

const entryFiles = [
  ...pluginEntries.map(pluginTypesFile),
  coreTypesFile('Encoding'),
  coreTypesFile('Theme')
]
for (const file of entryFiles) {
  if (!existsSync(file)) {
    console.error(`[param-hints] 找不到 ${file}，請先建置 @orbcharts/core 與各 plugin 套件`)
    process.exit(1)
  }
}

const program = ts.createProgram(entryFiles, {
  target: ts.ScriptTarget.ES2020,
  module: ts.ModuleKind.ESNext,
  moduleResolution: ts.ModuleResolutionKind.Bundler,
  strict: true,
  skipLibCheck: true,
  noEmit: true
})
const checker = program.getTypeChecker()

function findInterface (file, name) {
  const sourceFile = program.getSourceFile(file)
  if (!sourceFile) throw new Error(`無法讀取 ${file}`)
  for (const statement of sourceFile.statements) {
    if ((ts.isInterfaceDeclaration(statement) || ts.isTypeAliasDeclaration(statement)) && statement.name.text === name) {
      return checker.getTypeAtLocation(statement.name)
    }
  }
  throw new Error(`${file} 中找不到 ${name}`)
}

const normalizeText = text => text.replace(/\s+/g, ' ').replace(/;\s*\}/g, ' }').trim()

/** 說明：JSDoc 的第一段；沒有 JSDoc 時取宣告前的 // 註解 */
function getDoc (symbol) {
  const jsDoc = ts.displayPartsToString(symbol.getDocumentationComment(checker)).trim()
  if (jsDoc) {
    // 第一段；保留換行（條列項目），去除每行前後的空白
    return jsDoc.split(/\n\s*\n/)[0].split('\n').map(line => line.trim()).filter(Boolean).join('\n')
  }
  const declaration = symbol.valueDeclaration ?? symbol.declarations?.[0]
  if (!declaration) return ''
  const sourceText = declaration.getSourceFile().getFullText()
  const ranges = ts.getLeadingCommentRanges(sourceText, declaration.getFullStart()) ?? []
  const lines = ranges
    .map(range => sourceText.slice(range.pos, range.end))
    .filter(text => text.startsWith('//'))
    .map(text => text.replace(/^\/\/\s?/, '').trim())
    // 被註解掉的程式碼不當作說明
    .filter(text => text && !/^[\w$]+\??\s*:\s*[^ ]/.test(text) && !/[;{}]$/.test(text))
  return lines.join(' ')
}

/** 移除 undefined（選填欄位） */
function withoutUndefined (type) {
  if (type.isUnion()) {
    const types = type.types.filter(t => !(t.flags & ts.TypeFlags.Undefined))
    return types.length === 1 ? types[0] : { union: types }
  }
  return type
}

function unionMembers (type) {
  const t = withoutUndefined(type)
  if (t.union) return t.union
  return t.isUnion() ? t.types : [t]
}

/** 型別參照所指的 type alias 宣告（沒有則為 null） */
function aliasDeclarationOf (typeNode) {
  if (!typeNode || !ts.isTypeReferenceNode(typeNode)) return null
  let symbol = checker.getSymbolAtLocation(typeNode.typeName)
  if (!symbol) return null
  if (symbol.flags & ts.SymbolFlags.Alias) symbol = checker.getAliasedSymbol(symbol)
  return symbol.declarations?.find(d => ts.isTypeAliasDeclaration(d)) ?? null
}

/** 由型別節點依宣告順序取出字串常數（穿過 type alias） */
function literalOptionsFromNode (node, depth = 0) {
  if (!node || depth > 4) return []
  if (ts.isUnionTypeNode(node)) return node.types.flatMap(t => literalOptionsFromNode(t, depth))
  if (ts.isParenthesizedTypeNode(node)) return literalOptionsFromNode(node.type, depth)
  if (ts.isLiteralTypeNode(node) && ts.isStringLiteral(node.literal)) return [node.literal.text]
  const alias = aliasDeclarationOf(node)
  if (alias && !alias.typeParameters) return literalOptionsFromNode(alias.type, depth + 1)
  return []
}

/** 型別中的字串常數：先依宣告順序，再補上 checker 解析出的其他常數 */
function getStringOptions (type, typeNode) {
  const options = literalOptionsFromNode(typeNode)
  for (const member of unionMembers(type)) {
    if (member.isStringLiteral() && !options.includes(member.value)) {
      options.push(member.value)
    }
  }
  return options
}

/** 型別文字的成員（用來比較兩種寫法是否相同） */
const typeMembers = text => text.split(' | ').map(t => t.trim()).sort().join(' | ')

/** 展開別名後的型別文字（與原本的寫法相同時回傳 null） */
function expandedText (type, typeNode, text) {
  let expanded
  const alias = aliasDeclarationOf(typeNode)
  // T[number] aliases expose the values of a constant tuple as a literal union.
  // Resolve the members so the playground can offer a closed select field.
  if (alias && !alias.typeParameters && !ts.isIndexedAccessTypeNode(alias.type)) {
    expanded = normalizeText(alias.type.getText())
  } else {
    const members = unionMembers(type).map(member => checker.typeToString(member, undefined, ts.TypeFormatFlags.NoTruncation))
    // false | true → boolean；字串常數改用單引號（與原始碼的寫法一致）
    const hasBoolean = members.includes('false') && members.includes('true')
    expanded = normalizeText(members
      .filter(m => !hasBoolean || (m !== 'false' && m !== 'true'))
      .concat(hasBoolean ? ['boolean'] : [])
      .map(m => m.replace(/^"(.*)"$/, "'$1'"))
      .join(' | '))
  }
  return typeMembers(expanded) === typeMembers(text) ? null : expanded
}

function isFunctionType (type) {
  return unionMembers(type).every(member => member.getCallSignatures().length > 0)
}

/** 需要展開成子欄位的物件型別（非函式、非陣列、非聯集、有屬性、不是 Record/索引簽章） */
function isPlainObjectType (type) {
  const t = withoutUndefined(type)
  if (t.union) return false
  if (!(t.flags & ts.TypeFlags.Object)) return false
  if (checker.isArrayType(t) || checker.isTupleType(t)) return false
  if (t.getCallSignatures().length) return false
  if (checker.getIndexInfosOfType(t).length) return false
  return checker.getPropertiesOfType(t).length > 0
}

function arrayElementType (type) {
  const t = withoutUndefined(type)
  if (t.union) return null
  return checker.isArrayType(t) ? checker.getTypeArguments(t)[0] : null
}

/**
 * 遞迴記錄欄位：
 * - 物件：記錄物件本身（型別名稱），再展開子欄位
 * - 物件陣列：子欄位的路徑以 [] 表示項目（例如 multivariate.[].from）
 * - 其他：記錄型別文字、展開的型別、字串常數選項、說明
 */
function walk (type, prefix, hints, depth = 0, seen = new Set()) {
  if (depth > 6 || seen.has(type)) return
  const nextSeen = new Set(seen).add(type)
  for (const prop of checker.getPropertiesOfType(type)) {
    const declaration = prop.valueDeclaration ?? prop.declarations?.[0]
    if (!declaration) continue
    const propType = checker.getTypeOfSymbolAtLocation(prop, declaration)
    const path = prefix ? `${prefix}.${prop.name}` : prop.name
    const typeNode = declaration.type
    const text = normalizeText(typeNode ? typeNode.getText() : checker.typeToString(propType))
    const hint = { type: text }
    const doc = getDoc(prop)
    if (doc) hint.doc = doc

    if (isPlainObjectType(propType)) {
      hints[path] = hint
      walk(withoutUndefined(propType), path, hints, depth + 1, nextSeen)
      continue
    }
    const elementType = arrayElementType(propType)
    if (elementType && isPlainObjectType(elementType)) {
      hints[path] = hint
      hints[`${path}.[]`] = { type: normalizeText(checker.typeToString(elementType)) }
      walk(elementType, `${path}.[]`, hints, depth + 1, nextSeen)
      continue
    }
    if (!isFunctionType(propType)) {
      const expanded = expandedText(propType, typeNode, text)
      if (expanded) hint.expanded = expanded
      const options = getStringOptions(propType, typeNode)
      if (options.length) hint.options = options
    }
    hints[path] = hint
  }
}

function sortObject (object) {
  return Object.fromEntries(Object.keys(object).sort().map(key => [key, object[key]]))
}

function generate () {
  const plugins = {}
  for (const entry of pluginEntries) {
    const { name } = entry
    const typesFile = pluginTypesFile(entry)
    const hints = {}
    walk(findInterface(typesFile, `${name}PluginParams`), '', hints)
    const layers = findInterface(typesFile, `${name}AllLayerParams`)
    for (const layer of checker.getPropertiesOfType(layers)) {
      const declaration = layer.valueDeclaration ?? layer.declarations?.[0]
      const layerType = checker.getTypeOfSymbolAtLocation(layer, declaration)
      hints[layer.name] = { type: normalizeText(declaration.type ? declaration.type.getText() : checker.typeToString(layerType)) }
      walk(layerType, layer.name, hints)
    }
    plugins[name] = sortObject(hints)
  }
  const encoding = {}
  walk(findInterface(coreTypesFile('Encoding'), 'Encoding'), '', encoding)
  const theme = {}
  walk(findInterface(coreTypesFile('Theme'), 'Theme'), '', theme)
  return { plugins, encoding: sortObject(encoding), theme: sortObject(theme) }
}

const result = generate()
const output = JSON.stringify(result, null, 2) + '\n'

// ---- 缺少說明的欄位（只列出，不視為錯誤）----
const missingDocs = []
for (const [section, hints] of [...Object.entries(result.plugins), ['encoding', result.encoding], ['theme', result.theme]]) {
  for (const [path, hint] of Object.entries(hints)) {
    if (!hint.doc) missingDocs.push(`${section}.${path}`)
  }
}

if (!isCheck) {
  writeFileSync(OUTPUT, output)
  console.log(`[param-hints] 已產生 ${OUTPUT.replace(ROOT + '/', '')}`)
  console.log(`[param-hints] 沒有說明（JSDoc 或註解）的欄位：${missingDocs.length} 個`)
  if (process.argv.includes('--list-missing-docs')) {
    missingDocs.forEach(path => console.log(`  ${path}`))
  }
  process.exit(0)
}

// ---- --check ----
let failed = false
const current = existsSync(OUTPUT) ? readFileSync(OUTPUT, 'utf8') : ''
if (current !== output) {
  console.error('[param-hints] site/lib/playground/param-hints.generated.json 不是最新的，請執行 node scripts/generate-param-hints.mjs 並提交')
  failed = true
}

/** 預設參數的所有欄位路徑（陣列項目以 [] 表示；函式、Record 等葉節點不再展開） */
function collectPaths (value, prefix, hints, paths) {
  if (value === null || typeof value !== 'object') return
  const entries = Array.isArray(value)
    ? value.map((item, index) => ['[]', item, index])
    : Object.entries(value)
  for (const [key, child] of entries) {
    const path = prefix ? `${prefix}.${key}` : String(key)
    paths.add(path)
    // 型別為不展開的葉節點（例如 Record、聯集）時，不檢查其子欄位
    const hint = hints[path]
    if (hint && !Object.keys(hints).some(p => p.startsWith(`${path}.`))) continue
    collectPaths(child, path, hints, paths)
  }
}

function checkDefaults (section, defaults, hints) {
  const paths = new Set()
  collectPaths(defaults, '', hints, paths)
  const missing = [...paths].filter(path => !hints[path])
  if (missing.length) {
    console.error(`[param-hints] ${section} 的預設參數中有欄位找不到型別：\n${missing.map(p => `  ${p}`).join('\n')}`)
    failed = true
  }
}

const loadedModules = new Map()
for (const entry of pluginEntries) {
  const { name, packageDir } = entry
  if (!loadedModules.has(packageDir)) {
    loadedModules.set(packageDir, await import(pathToFileURL(join(packageDir, 'dist/es/index.js')).href))
  }
  const mod = loadedModules.get(packageDir)
  const instance = new mod[name]()
  checkDefaults(name, instance.getParams(), result.plugins[name])
}
const coreDefaults = await import(pathToFileURL(join(CORE_DIR, 'dist/es/chart/defaults.js')).href)
checkDefaults('encoding', coreDefaults.DEFAULT_DATA_ENCODING, result.encoding)
const themes = await import(pathToFileURL(join(ROOT, 'packages/@orbcharts/theme-basic/dist/es/index.js')).href)
for (const [name, theme] of Object.entries(themes)) {
  checkDefaults(name, theme, result.theme)
}

if (failed) process.exit(1)
console.log('[param-hints] 檢查通過')
