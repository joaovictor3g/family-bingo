import { defineConfig } from 'vite'
import tailwindcss from '@tailwindcss/vite'
import { version } from './package.json' with { type: 'json' }

export default defineConfig({
  plugins: [tailwindcss()],
  define: { __VERSION__: JSON.stringify(version) },
  build: { rolldownOptions: { input: ['index.html', 'host.html'] } },
})
