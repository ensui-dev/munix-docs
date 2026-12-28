<!-- SPDX-License-Identifier: CC0-1.0 -->
<!-- The menu of the whole site (munix.ensui.dev), the same on every page. These pages lie outside the docs' own folder:
     target="_self" makes the browser load them; without it VitePress would look for them among the docs. -->
<script setup lang="ts">
import { withBase } from 'vitepress'

const links = [['/builder', 'Builder'], ['/how', 'How it works'], ['/devices', 'Devices']]
</script>

<template>
  <nav class="site-links" aria-label="Main">
    <a v-for="[href, text] in links" :key="href" :href="href" target="_self">{{ text }}</a>
    <a class="here" :href="withBase('/')" aria-current="true">Docs</a>
  </nav>
</template>
