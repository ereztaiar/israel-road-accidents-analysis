import { readFileSync } from 'node:fs'
import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

const SITE_URL = 'https://ereztaiar.github.io/israel-road-accidents-analysis/'

/** Fills in the search and sharing tags of index.html from the data, so new years reach them too. */
function pageTags(): Plugin {
  return {
    name: 'page-tags',
    transformIndexHtml: {
      order: 'pre',
      handler(html) {
        const entries: { id: string; data: Record<string, number>[] }[] = JSON.parse(
          readFileSync(new URL('../chart_data/chart_data.json', import.meta.url), 'utf-8'),
        )
        const summary = entries.find(({ id }) => id === 'summary')!.data[0]
        const years = `${summary.first_year}–${summary.last_year}`
        const description = `מפה אינטראקטיבית וגרפים של ${summary.accidents.toLocaleString('en-US')} תאונות דרכים עם נפגעים בישראל, ${years}: איפה ומתי הן קורות, לפי כביש, צומת, חומרה והולכי רגל.`
        const structuredData = {
          '@context': 'https://schema.org',
          '@type': 'WebSite',
          name: 'תאונות דרכים עם נפגעים בישראל',
          url: SITE_URL,
          description,
          inLanguage: 'he',
          author: { '@type': 'Person', name: 'Erez Taiar', url: 'https://www.linkedin.com/in/erez-taiar/' },
          isBasedOn: 'https://data.gov.il/he/datasets/lamas/2023-puf',
        }
        return html
          .replaceAll('%YEARS%', years)
          .replaceAll('%DESCRIPTION%', description)
          .replaceAll('%SITE_URL%', SITE_URL)
          .replaceAll('%STRUCTURED_DATA%', JSON.stringify(structuredData))
      },
    },
  }
}

/** The list of pages for search engines. Its address is given to Google in Search Console. */
function sitemap(): Plugin {
  return {
    name: 'sitemap',
    apply: 'build',
    generateBundle() {
      const source = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n  <url><loc>${SITE_URL}</loc></url>\n</urlset>\n`
      this.emitFile({ type: 'asset', fileName: 'sitemap.xml', source })
    },
  }
}

export default defineConfig(({ command }) => ({
  // GitHub Pages serves the built site from a folder named after the repo; the local site stays at /.
  base: command === 'build' ? new URL(SITE_URL).pathname : '/',
  plugins: [react(), tailwindcss(), pageTags(), sitemap()],
  worker: { format: 'es' },
  server: {
    watch: {
      // Docker Desktop on Windows doesn't forward file events across the bind mount.
      usePolling: true,
    },
  },
}))
