<!-- SPDX-License-Identifier: CC0-1.0 -->
<!-- The menu of the whole site (munix.ensui.dev), the same on every page. These pages lie outside the docs' own folder:
     target="_self" makes the browser load them; without it VitePress would look for them among the docs. -->
<script setup lang="ts">
import { onMounted, onUnmounted, ref } from 'vue'
import { withBase } from 'vitepress'

type Page = [string, string, string]
const build: Page[] = [['/builder', 'Builder', 'Choose finished parts'], ['/first', 'Your first firmware', 'Write your own'],
  ['/try', 'Try your firmware', 'On your computer, without a device']]
const resources: Page[] = [['/resources', 'All resources', 'Everything in one place'], ['/guides', 'Guides', 'Step by step'],
  ['/examples', 'Examples', 'Firmware and apps to start from'], ['/parts', 'Parts', 'What you can build with'],
  ['', 'Docs', 'The design, the details, the tests'], ['/words', 'Words explained', 'In plain language']]
const about: Page[] = [['/about', 'About MUNIX', 'The short version'], ['/why', 'Why MUNIX exists', 'What it wants to change'],
  ['/how', 'How it works', 'Parts, checks and memory'], ['/protection', 'How it protects the device', 'When an app goes wrong'],
  ['/tested', 'Tested on a device', 'What was tried, and the records'], ['/licences', 'Licences', 'What you may do with it']]

// a group closes on Escape, on a press elsewhere and when one of its pages is opened
const nav = ref<HTMLElement>()
const open = () => [...(nav.value?.querySelectorAll<HTMLDetailsElement>('details[open]') ?? [])]
const press = (e: Event) => open().forEach((d) => { if (!d.contains(e.target as Node) || (e.target as Element).closest('a')) d.open = false })
const key = (e: KeyboardEvent) => { if (e.key === 'Escape') open().forEach((d) => { d.open = false; d.querySelector('summary')?.focus() }) }
onMounted(() => { addEventListener('click', press); addEventListener('keydown', key) })
onUnmounted(() => { removeEventListener('click', press); removeEventListener('keydown', key) })
</script>

<template>
  <nav ref="nav" class="site-links" aria-label="Main">
    <details>
      <summary>Build</summary>
      <ul><li v-for="[href, name, what] in build" :key="href"><a :href="href" target="_self"><b>{{ name }}</b><span>{{ what }}</span></a></li></ul>
    </details>
    <a href="/devices" target="_self">Devices</a>
    <details>
      <summary class="here">Resources</summary>
      <ul><li v-for="[href, name, what] in resources" :key="name">
        <a v-if="href" :href="href" target="_self"><b>{{ name }}</b><span>{{ what }}</span></a>
        <a v-else :href="withBase('/')" aria-current="true"><b>{{ name }}</b><span>{{ what }}</span></a>
      </li></ul>
    </details>
    <details>
      <summary>About</summary>
      <ul><li v-for="[href, name, what] in about" :key="href"><a :href="href" target="_self"><b>{{ name }}</b><span>{{ what }}</span></a></li></ul>
    </details>
    <a class="find" href="/search" target="_self"><svg viewBox="0 0 20 20" aria-hidden="true"><path d="M8.5 2.5a6 6 0 1 0 0 12 6 6 0 0 0 0-12zM13 13l5 5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" /></svg>Search</a>
  </nav>
</template>
