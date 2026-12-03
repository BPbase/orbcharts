import { defineConfig } from 'vite'
import dts from 'vite-plugin-dts'
import path from 'path'
// 建置分兩次（package.json 的 build script）：
// - ES（預設）：保留模組結構（dist/es/），依賴設為 external，讓使用者的 bundler 去重與 tree-shaking；
//   另輸出 dist/orbcharts.es.js 轉出 dist/es/index.mjs，維持舊路徑相容。宣告檔也在這次產生。
// - UMD（--mode umd）：單一檔案、自帶依賴，供 CDN 的 <script> 使用。
// orbcharts 為整合套件：ES 版直接轉出 @orbcharts/core 與 @orbcharts/plugin-basic；UMD 版以 alias 將兩者打包進單一檔案
const esExternal = (id) => /^(rxjs|d3)(-|\/|$)/.test(id) || id.startsWith('@orbcharts/')

// ES 版的舊路徑入口：dist/orbcharts.es.js → dist/es/index.mjs
const legacyEsEntry = () => ({
  name: 'legacy-es-entry',
  generateBundle () {
    this.emitFile({ type: 'asset', fileName: 'orbcharts.es.js', source: "export * from './es/index.mjs'\n" })
  }
})

export default defineConfig(({ mode }) => {
  const isUmd = mode === 'umd'
  return {
    plugins: isUmd
      ? []
      : [
      dts({
        insertTypesEntry: true,
        // 宣告檔輸出在 dist/src/（與 package.json 的 types、exports 路徑一致）
        entryRoot: '.',
        // 測試檔不產生宣告檔
        exclude: ['src/**/*.test.ts', 'src/test/**', 'vite.config.js'],
        aliasesExclude: [/@orbcharts\//],
        // 有型別錯誤時中止建置：宣告檔產生失敗仍會留下空殼的型別入口，發佈後 TypeScript 使用者會找不到任何匯出
        afterDiagnostic: diagnostics => {
          if (diagnostics.length) {
            throw new Error(`型別檢查有 ${diagnostics.length} 個錯誤，已中止建置（宣告檔不完整）`)
          }
        }
      }),
          legacyEsEntry()
        ],
    resolve: isUmd
      ? {
          alias: {
            '@orbcharts/core': path.resolve(__dirname, '../@orbcharts/core/src/index.ts'),
            '@orbcharts/plugin-basic': path.resolve(__dirname, '../@orbcharts/plugin-basic/src/index.ts'),
          }
        }
      : {},
    compilerOptions: {
      composite: true
    },
    test: {
      include: ['src/**/*.test.ts'],
      environment: 'node'
    },
    build: isUmd
      ? {
          emptyOutDir: false,
          lib: {
            entry: 'src/index.ts',
            name: 'orbcharts',
            formats: ['umd'],
            fileName: () => 'orbcharts.umd.js'
          },

        }
      : {
          lib: {
            entry: 'src/index.ts',
            formats: ['es'],
            // orbcharts 的 package.json 沒有 "type": "module"（保留 require 讀取 UMD 的相容性），ES 入口以 .mjs 讓 Node 正確辨識
            fileName: (_format, entryName) => `es/${entryName}.mjs`
          },
          rollupOptions: {
            external: esExternal,
            output: {
              preserveModules: true,
              preserveModulesRoot: 'src'
            }
          }
        }
  }
})
