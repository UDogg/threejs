import { readFileSync } from 'node:fs'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

const SITE = 'https://threejs-black.vercel.app'
const escape = (text) => text.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])

// Fills the page's head from the content file, so search results and shared
// links stay in step with what the portal publishes.
const head = () => ({
  name: 'head-from-content',
  transformIndexHtml: {
    order: 'pre',
    handler(html, { path }) {
      if (path.startsWith('/admin')) return html
      const { hero, about, contact, projects } = JSON.parse(readFileSync('src/content/portfolio.json', 'utf8'))
      const title = escape(`${contact.fullName} | Backend and full stack developer`)
      const description = escape(hero.tagline)
      const person = {
        '@context': 'https://schema.org', '@type': 'Person', name: contact.fullName, url: SITE,
        description: hero.tagline, sameAs: [contact.github, contact.linkedin, contact.website].filter(Boolean),
      }
      return html.replace('<!--head-->', `<title>${title}</title>
    <meta name="description" content="${description}" />
    <link rel="canonical" href="${SITE}/" />
    <meta property="og:type" content="website" />
    <meta property="og:url" content="${SITE}/" />
    <meta property="og:title" content="${title}" />
    <meta property="og:description" content="${description}" />
    <meta property="og:image" content="${SITE}/og.jpg" />
    <meta property="og:image:width" content="1200" />
    <meta property="og:image:height" content="630" />
    <meta name="twitter:card" content="summary_large_image" />
    <script type="application/ld+json">${JSON.stringify(person).replace(/</g, '\\u003c')}</script>`)
        .replace('<!--text-->', `<noscript>
      <h1>${escape(contact.fullName)}</h1>
      ${about.text.split(/\n+/).map((p) => `<p>${escape(p)}</p>`).join('')}
      <p><a href="mailto:${escape(contact.email)}">${escape(contact.email)}</a>, <a href="/resume.pdf">resume</a>, <a href="${escape(contact.github)}">GitHub</a></p>
      <ul>${projects.map((p) => `<li><strong>${escape(p.name)}</strong>: ${escape(p.description)}</li>`).join('')}</ul>
    </noscript>`)
    },
  },
})

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [head(), react()],
  build: {
    chunkSizeWarningLimit: 1000, // three.js, loaded behind the counter
    rollupOptions: {
      // The portal and the project stories are their own pages, so visitors never download it.
      input: {
        main: 'index.html', admin: 'admin/index.html',
        distkv: 'projects/distkv/index.html', siegeseal: 'projects/siegeseal/index.html', memanalyzer: 'projects/memanalyzer/index.html',
        threebody: 'three-body/index.html', opening: 'opening/index.html',
      },
    },
  },
})
