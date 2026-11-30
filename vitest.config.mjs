import { defineConfig } from 'vitest/config'
import path from 'node:path'
import { transform } from 'esbuild'

export default defineConfig({
  resolve: { alias: { '@': path.resolve(process.cwd()) } },
  plugins: [
    {
      name: 'jsx-in-js',
      enforce: 'pre',
      async transform(code, id) {
        const file = id.split('?')[0]
        if (file.includes('node_modules') || !file.endsWith('.js')) return null
        if (!/<[A-Za-z]/.test(code)) return null
        const result = await transform(code, {
          loader: 'jsx',
          jsx: 'automatic',
          sourcefile: file,
          sourcemap: true,
        })
        return { code: result.code, map: result.map }
      },
    },
  ],
  test: {
    environment: 'node',
    environmentMatchGlobs: [['tests/listPage.test.js', 'jsdom'], ['tests/printBarI18n.test.js', 'jsdom']],
    include: ['tests/**/*.test.js'],
  },
})
