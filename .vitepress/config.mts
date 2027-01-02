// SPDX-License-Identifier: CC0-1.0
// Site configuration for the GitHub Pages build of munix-docs (adapted from hidizs-ap30-docs).
// The Markdown pages stay plain GitHub-flavoured Markdown: nothing here requires front matter,
// so every page reads the same on github.com and on the site.
import { defineConfig, type DefaultTheme } from 'vitepress'
import GithubSlugger from 'github-slugger'
import { readFileSync, existsSync, readdirSync } from 'node:fs'
import { join, dirname, posix } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const repo = 'https://github.com/ensui-dev/munix-docs'
const codeRepo = 'https://github.com/ensui-dev/munix'
// Public address of the site (GitHub Pages custom domain now, the same subdomain on DevForge later).
// DOCS_SITE / DOCS_BASE override it, e.g. DOCS_BASE=/munix-docs/ for a build without the custom domain.
const site = (process.env.DOCS_SITE ?? 'https://munix.ensui.dev').replace(/\/$/, '')
const base = process.env.DOCS_BASE ?? '/'

// Section order and page order come from the "Layout" block in README.md, so the README stays
// the single place that defines the structure.
const sections: { dir: string; title: string; auto?: boolean }[] = [
  { dir: 'overview', title: 'Overview' },
  { dir: 'specs', title: 'Specifications' },
  { dir: 'milestones', title: 'Milestones and tests', auto: true },
  { dir: 'community', title: 'Community' },
]

// milestones/ is copied from the munix repo (tools/sync_munix.py): its pages are listed from the folder,
// building.md first, then t0, then the milestones in name order (m2 < m3 < m4 < m4d < ...).
function autoOrder(dir: string): string[] {
  const rank = (f: string) => (f === 'building.md' ? '0' : f === 't0.md' ? '1' : '2' + f)
  return readdirSync(join(root, dir))
    .filter((f) => f.endsWith('.md') && f !== 'README.md')
    .sort((a, b) => rank(a).localeCompare(rank(b)))
}

function layoutOrder(): Map<string, string[]> {
  const order = new Map<string, string[]>()
  const readme = readFileSync(join(root, 'README.md'), 'utf8')
  const block = readme.split('## Layout')[1]?.split('```')[1] ?? ''
  let dir = ''
  for (const line of block.split('\n')) {
    const d = line.match(/^([a-z_]+)\/\s*$/)
    if (d) { dir = d[1]; order.set(dir, []); continue }
    const f = line.match(/^\s+([A-Za-z0-9_]+\.md)\b/)
    if (f && dir) order.get(dir)!.push(f[1])
  }
  return order
}

function pageTitle(file: string): string {
  const text = readFileSync(join(root, file), 'utf8')
  const h = text.match(/^#\s+(.+)$/m)
  return h ? h[1].replace(/[`*_]/g, '').trim() : file
}

// architecture/: one folder per part, one folder per chapter; the names of the chapters are the headings of the part's README.
function architecture(): DefaultTheme.SidebarItem {
  const dir = join(root, 'architecture')
  const parts = existsSync(dir) ? readdirSync(dir).filter((d) => existsSync(join(dir, d, 'README.md'))).sort() : []
  return {
    text: 'Architecture', link: '/architecture/', collapsed: true,
    items: parts.map((part) => {
      const chapters = readFileSync(join(dir, part, 'README.md'), 'utf8').split(/^## /m).slice(1)
      return {
        text: pageTitle(`architecture/${part}/README.md`), link: `/architecture/${part}/`, collapsed: true,
        items: chapters.map((c) => {
          const pages = [...c.matchAll(/^\| \[(.+?)\]\((\S+?)\.md\)/gm)]
          // "Part: subject" is shortened to "Part"; where several pages of a chapter share the part, to "Subject"
          const names = pages.map((m) => m[1].split(':')[0])
          return {
            text: c.split('\n')[0].trim(), collapsed: true,
            items: pages.map((m, i) => {
              const rest = m[1].slice(names[i].length + 1).trim()
              const shared = rest && names.filter((n) => n === names[i]).length > 1
              return { text: shared ? rest[0].toUpperCase() + rest.slice(1) : names[i], link: `/architecture/${part}/${m[2]}` }
            }),
          }
        }),
      }
    }),
  }
}

function sidebar(): DefaultTheme.SidebarItem[] {
  const order = layoutOrder()
  return sections.map(({ dir, title, auto }) => {
    const files = (auto ? autoOrder(dir) : order.get(dir) ?? []).filter((f) => existsSync(join(root, dir, f)))
    const items = files
      .filter((f) => f !== 'README.md')
      .map((f) => ({ text: pageTitle(`${dir}/${f}`), link: `/${dir}/${f.replace(/\.md$/, '')}` }))
    const hasIndex = existsSync(join(root, dir, 'README.md'))
    return {
      text: title,
      link: hasIndex ? `/${dir}/` : undefined,
      collapsed: dir !== 'overview',
      items,
    }
  })
}

// Heading anchors use GitHub's rules, so "Contents" links written for github.com work here too.
const slugger = new GithubSlugger()

export default defineConfig({
  lang: 'en',
  title: 'MUNIX docs',
  // light or dark as the reader's system says, like the rest of the website
  appearance: 'force-auto',
  head: [['link', { rel: 'icon', href: '/icon.svg' }]],
  description: 'MUNIX: a free, modular nanokernel and firmware for the Rockchip RKNanoD (Hidizs AP30). Architecture, specifications, milestones.',
  base,
  cleanUrls: true,
  sitemap: { hostname: `${site}${base}` },
  lastUpdated: true,
  srcExclude: ['LICENSES/**', '.github/**', 'node_modules/**', 'tools/**', '.munix/**'],
  rewrites: {
    'README.md': 'index.md',
    ':dir/README.md': ':dir/index.md',
    ':dir/:sub/README.md': ':dir/:sub/index.md',
  },
  markdown: {
    // The pages contain no intended HTML; text such as `<id>` or `<= 0x40` must stay text.
    html: false,
    // `{offset, size}` in tables and text is data, not markdown-it attribute syntax.
    attrs: { disable: true },
    // Links to files that are not pages (LICENSE, LICENSES/*.txt, .github/...) point to the file on
    // GitHub on the site, and links to README.md go to the folder index, while the Markdown keeps
    // plain relative links that also work on github.com.
    config: (md) => {
      // ```mermaid blocks: GitHub renders them natively; on the site the theme renders them in the browser
      // (.vitepress/theme/mermaid.ts). Until then, and without JavaScript, the source shows as a code block.
      const fence = md.renderer.rules.fence!
      md.renderer.rules.fence = (tokens, idx, options, env, self) => {
        const tok = tokens[idx]
        if (tok.info.trim() !== 'mermaid') return fence(tokens, idx, options, env, self)
        const src = encodeURIComponent(tok.content)
        return `<div class="mermaid-diagram" data-src="${src}" v-pre><pre class="mermaid-source"><code>${md.utils.escapeHtml(tok.content)}</code></pre></div>`
      }
      // Full addresses of the website around these docs stay in the same tab and carry no "leads away" sign.
      const link = md.renderer.rules.link_open!
      md.renderer.rules.link_open = (tokens, idx, options, env, self) => {
        const out = link(tokens, idx, options, env, self)
        const href = tokens[idx].attrGet('href') ?? ''
        return href === site || href.startsWith(`${site}/`) ? out.replace(/ target="_blank"/, ' target="_self"').replace(/ rel="[^"]*"/, '') : out
      }
      md.core.ruler.push('repo_file_links', (state) => {
        const page: string = (state.env as any).relativePath ?? ''
        for (const block of state.tokens) {
          for (const tok of block.children ?? []) {
            if (tok.type !== 'link_open') continue
            const href = tok.attrGet('href')
            if (!href || /^[a-z]+:|^#|^\//i.test(href)) continue
            const [path, hash] = href.split('#')
            const target = posix.normalize(posix.join(posix.dirname(page), path))
            if (/^(LICENSE|LICENSES\/.+|\.github\/.+)$/.test(target)) {
              tok.attrSet('href', `${repo}/blob/main/${target}${hash ? '#' + hash : ''}`)
            }
            // Plain links to full-size photos: serve the file from the repository (raw), since only
            // embedded images (![...]) are copied into the site build.
            else if (/^images\/.+\.(jpe?g|png)$/i.test(target)) {
              tok.attrSet('href', `${repo}/raw/main/${target}`)
            }
            // README.md pages are served as their folder's index (see rewrites).
            else if (/(^|\/)README\.md$/.test(path)) {
              tok.attrSet('href', path.replace(/README\.md$/, 'index.md') + (hash ? '#' + hash : ''))
            }
          }
        }
      })
    },
    anchor: {
      slugify: (s: string) => { slugger.reset(); return slugger.slug(s) },
    },
  },
  themeConfig: {
    // the website's own menu is in theme/SiteLinks.vue; its front page is outside the docs
    logoLink: { link: '/', target: '_self' },
    siteTitle: false,
    nav: [],
    sidebar: [
      ...sidebar().flatMap((s) => (s.text === 'Specifications' ? [s, architecture()] : [s])),
      { text: 'Contribute', link: '/CONTRIBUTING' },
    ],
    outline: { level: [2, 3] },
    // links that leave the site carry a sign, as on the other pages
    externalLinkIcon: true,
    // no search of VitePress's own: /search looks through these pages and the website's (tools/make_search.py)
    socialLinks: [{ icon: 'github', link: codeRepo }],
    editLink: { pattern: `${repo}/edit/main/:path`, text: 'Edit this page on GitHub' },
    footer: {
      message: 'Text CC BY 4.0 · data tables and snippets CC0 1.0 · milestone pages GPL-2.0-only (from the munix repo) · not affiliated with Hidizs or Rockchip',
      copyright: 'the MUNIX contributors',
    },
  },
})
