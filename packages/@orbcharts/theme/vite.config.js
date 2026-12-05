import { defineConfig } from 'vite'

export default defineConfig({
  build: {
    emptyOutDir: false,
    lib: { entry: 'src/index.ts', name: 'orbchartsTheme', formats: ['umd'], fileName: () => 'orbcharts-theme.umd.cjs' }
  }
})
