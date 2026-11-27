import { defineConfig } from 'vite'

// Builds the library: one ES module, with React left to the app that uses it.
export default defineConfig({
  publicDir: false,
  build: {
    lib: { entry: 'src/index.ts', formats: ['es'], fileName: () => 'index.js' },
    minify: false,
    rollupOptions: {
      external: ['react', 'react-dom', 'react/jsx-runtime'],
      // Components use the browser, which frameworks such as Next.js must be told.
      output: { banner: "'use client';" },
    },
  },
  esbuild: { jsx: 'automatic' },
})
