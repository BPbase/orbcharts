// Preserve the CDN filename and expose the same UMD bundle as CommonJS to Node.
import { copyFileSync, existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { createRequire } from 'node:module'

const ts = createRequire(resolve('package.json'))('typescript')

const pkg = JSON.parse(readFileSync('package.json', 'utf8'))
copyFileSync(pkg.unpkg, pkg.exports['.'].require)

// NodeNext resolves declaration specifiers as runtime paths, including the
// index.js of directory imports. Resolve against the emitted declaration tree.
const root = 'dist/src'
for (const entry of readdirSync(root, { recursive: true })) {
  if (!entry.endsWith('.d.ts')) continue
  const file = join(root, entry)
  let source = readFileSync(file, 'utf8')
  const imports = ts.preProcessFile(source).importedFiles
  for (const { fileName, pos } of imports.reverse()) {
    if (!fileName.startsWith('.') || /\.[cm]?js$/.test(fileName)) continue
    const target = resolve(dirname(file), fileName)
    const suffix = existsSync(target + '.d.ts') ? '.js' : '/index.js'
    if (!existsSync(suffix === '.js' ? target + '.d.ts' : join(target, 'index.d.ts'))) {
      throw new Error('Unresolved declaration import ' + fileName + ' in ' + file)
    }
    const end = pos + 1 + fileName.length
    source = source.slice(0, end) + suffix + source.slice(end)
  }
  writeFileSync(file, source)
}
