import { defineConfig } from 'vite'
import dts from 'vite-plugin-dts'

// 建置分兩次（package.json 的 build script）：
// - ES（預設）：保留模組結構（dist/es/），依賴設為 external，讓使用者的 bundler 去重與 tree-shaking；
//   另輸出 dist/orbcharts-core.es.js 轉出 dist/es/index.js，維持舊路徑相容。宣告檔也在這次產生。
// - UMD（--mode umd）：單一檔案、自帶依賴，供 CDN 的 <script> 使用。
// UMD global 名稱：必須是合法的 JS 識別字，且需與 plugin-basic 的 rollupOptions.output.globals['@orbcharts/core']（orbchartsCore）一致
const esExternal = (id) => /^rxjs(\/|$)/.test(id)

// ES 版的舊路徑入口：dist/orbcharts-core.es.js → dist/es/index.js
const legacyEsEntry = () => ({
  name: 'legacy-es-entry',
  generateBundle () {
    this.emitFile({ type: 'asset', fileName: 'orbcharts-core.es.js', source: "export * from './es/index.js'\n" })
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
        // 有型別錯誤時中止建置：宣告檔產生失敗仍會留下空殼的型別入口，發佈後 TypeScript 使用者會找不到任何匯出
        afterDiagnostic: diagnostics => {
          if (diagnostics.length) {
            throw new Error(`型別檢查有 ${diagnostics.length} 個錯誤，已中止建置（宣告檔不完整）`)
          }
        }
      }),
          legacyEsEntry()
        ],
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
            name: 'orbchartsCore',
            formats: ['umd'],
            fileName: () => 'orbcharts-core.umd.js'
          },

        }
      : {
          lib: {
            entry: 'src/index.ts',
            formats: ['es'],
            fileName: (_format, entryName) => `es/${entryName}.js`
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
