import { defineConfig } from 'vite'
import tailwindcss from '@tailwindcss/vite'
import { version } from './package.json' with { type: 'json' }

export default defineConfig(({ mode }) => ({
  plugins: [tailwindcss()],
  define: { __VERSION__: JSON.stringify(version) },
  build: {
    outDir: mode === 'dev' ? 'dist-dev' : 'dist',
    rolldownOptions: { input: ['index.html', 'host.html', ...(mode === 'dev' ? ['dev.html'] : [])] },
  },
}))
