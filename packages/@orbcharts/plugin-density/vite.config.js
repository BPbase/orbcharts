import { defineConfig } from 'vite'
import dts from 'vite-plugin-dts'

// 建置分兩次（package.json 的 build script）：
// - ES（預設）：保留模組結構（dist/es/），依賴設為 external，支援 tree-shaking；
//   另輸出 dist/orbcharts-plugin-density.es.js 轉出 dist/es/index.js。宣告檔也在這次產生。
// - UMD（--mode umd）：單一檔案、自帶依賴（除 @orbcharts/core 外），供 CDN 的 <script> 使用。
const esExternal = (id) => /^(rxjs|d3)(-|\/|$)/.test(id) || id.startsWith('@orbcharts/')

const legacyEsEntry = () => ({
  name: 'legacy-es-entry',
  generateBundle () {
    this.emitFile({ type: 'asset', fileName: 'orbcharts-plugin-density.es.js', source: "export * from './es/index.js'\n" })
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
            // 有型別錯誤時中止建置，避免留下不完整的型別入口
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
            name: 'orbchartsPluginDensity',
            formats: ['umd'],
            fileName: () => 'orbcharts-plugin-density.umd.js'
          },
          rollupOptions: {
            external: ['@orbcharts/core', '@orbcharts/plugin-basic'],
            output: {
              globals: {
                '@orbcharts/core': 'orbchartsCore',
                '@orbcharts/plugin-basic': 'orbchartsPluginBasic'
              }
            }
          }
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
