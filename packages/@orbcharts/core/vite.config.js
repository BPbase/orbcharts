import { defineConfig } from 'vite'
import dts from 'vite-plugin-dts'

export default defineConfig(({ command, mode }) => {
  return {
    plugins: [
      dts({
        insertTypesEntry: true,
        // 測試檔不產生宣告檔
        exclude: ['src/**/*.test.ts', 'src/test/**'],
        // 有型別錯誤時中止建置：宣告檔產生失敗仍會留下空殼的型別入口，發佈後 TypeScript 使用者會找不到任何匯出
        afterDiagnostic: diagnostics => {
          if (diagnostics.length) {
            throw new Error(`型別檢查有 ${diagnostics.length} 個錯誤，已中止建置（宣告檔不完整）`)
          }
        }
      })
    ],
    compilerOptions: {
      composite: true
    },
    test: {
      include: ['src/**/*.test.ts'],
      environment: 'node'
    },
    build: {
      lib: {
        entry: "src/index.ts",
        // UMD global 名稱：必須是合法的 JS 識別字，且需與 plugin-basic 的
        // rollupOptions.output.globals['@orbcharts/core']（orbchartsCore）一致
        name: 'orbchartsCore',
        formats: ["es", "umd"],
        fileName: format => `orbcharts-core.${format}.js`
      },
    }
  }
})