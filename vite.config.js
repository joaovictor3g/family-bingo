import { defineConfig } from 'vite'
import tailwindcss from '@tailwindcss/vite'
import { version } from './package.json' with { type: 'json' }

// Asks for the two typefaces together with the page. Otherwise the browser finds out about them only after the styles and the scripts.
const preloadFonts = {
  name: 'preload-fonts',
  transformIndexHtml: {
    order: 'post',
    handler: (_, { bundle = {} }) => Object.keys(bundle)
      .filter((file) => /(lilita-one-latin-400|sofia-sans-latin-wght)[^/]*\.woff2$/.test(file))
      .map((file) => ({ tag: 'link', attrs: { rel: 'preload', as: 'font', type: 'font/woff2', crossorigin: true, href: `/${file}` }, injectTo: 'head' })),
  },
}

export default defineConfig(({ mode }) => ({
  plugins: [tailwindcss(), preloadFonts],
  define: { __VERSION__: JSON.stringify(version) },
  build: {
    outDir: mode === 'dev' ? 'dist-dev' : 'dist',
    rolldownOptions: { input: ['index.html', 'host.html', ...(mode === 'dev' ? ['dev.html'] : [])] },
  },
}))
