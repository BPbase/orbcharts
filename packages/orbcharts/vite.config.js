import { defineConfig } from 'vite'
import dts from 'vite-plugin-dts'
import path from 'path'

export default defineConfig(({ command, mode }) => {
  return {
    plugins: [
      dts({
        insertTypesEntry: true,
        // 有型別錯誤時中止建置：宣告檔產生失敗仍會留下空殼的型別入口，發佈後 TypeScript 使用者會找不到任何匯出
        afterDiagnostic: diagnostics => {
          if (diagnostics.length) {
            throw new Error(`型別檢查有 ${diagnostics.length} 個錯誤，已中止建置（宣告檔不完整）`)
          }
        },
        aliasesExclude: [/@orbcharts\//]
      })
    ],
    resolve: {
      alias: {
        '@orbcharts/core': path.resolve(__dirname, '../@orbcharts/core/src/index.ts'),
        '@orbcharts/plugin-basic': path.resolve(__dirname, '../@orbcharts/plugin-basic/src/index.ts'),
      }
    },
    compilerOptions: {
      composite: true
    },
    build: {
      lib: {
        entry: "src/index.ts",
        name: 'orbcharts',
        formats: ["es", "umd"],
        fileName: format => `orbcharts.${format}.js`
      },
    }
  }
})