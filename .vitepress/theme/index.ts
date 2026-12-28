// SPDX-License-Identifier: CC0-1.0
import { defineComponent, h } from 'vue'
import DefaultTheme from 'vitepress/theme'
import type { Theme } from 'vitepress'
import { setupMermaid } from './mermaid'
import SiteLinks from './SiteLinks.vue'
import SiteName from './SiteName.vue'
import './custom.css'

// The default layout with the website's name and menu, plus the Mermaid renderer.
const Layout = defineComponent({
  setup() {
    setupMermaid()
    return () => h(DefaultTheme.Layout, null, {
      'nav-bar-title-before': () => h(SiteName),
      'nav-bar-content-before': () => h(SiteLinks),
      'nav-screen-content-before': () => h(SiteLinks),
    })
  },
})

export default {
  extends: DefaultTheme,
  Layout,
} satisfies Theme
