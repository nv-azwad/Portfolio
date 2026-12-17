import { defineConfig, type Plugin } from 'vite'
import path from 'path'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { buildHead, buildRobots, buildSitemap } from './src/config/head'

/**
 * Writes the <head> tags (title, description, canonical, Open Graph, Twitter, JSON-LD) into
 * index.html, and emits robots.txt and sitemap.xml, all from src/config/site.ts.
 */
function siteMeta(): Plugin {
  return {
    name: 'site-meta',
    transformIndexHtml(html) {
      if (!html.includes('<!--app-head-->')) {
        throw new Error('site-meta: the <!--app-head--> marker is missing from index.html')
      }
      return html.replace('<!--app-head-->', buildHead())
    },
    generateBundle(options) {
      // Only the client build ships these files; the prerender's server build skips them.
      if (options.format !== 'es' || this.environment?.config.build.ssr) return
      this.emitFile({ type: 'asset', fileName: 'robots.txt', source: buildRobots() })
      const lastmod = new Date().toISOString().slice(0, 10)
      this.emitFile({ type: 'asset', fileName: 'sitemap.xml', source: buildSitemap(undefined, lastmod) })
    },
  }
}

export default defineConfig({
  plugins: [
    // The React and Tailwind plugins are both required for Make, even if
    // Tailwind is not being actively used – do not remove them
    react(),
    tailwindcss(),
    siteMeta(),
  ],
  resolve: {
    alias: {
      // Alias @ to the src directory
      '@': path.resolve(__dirname, './src'),
    },
  },
})
