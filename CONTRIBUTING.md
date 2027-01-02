# Contributing

Corrections and additions are welcome, as issues or pull requests. The [code of conduct](CODE_OF_CONDUCT.md) applies here;
security problems go where [SECURITY.md](SECURITY.md) says.

* **Milestone pages** (`milestones/`) are copies: change them in the munix repository's `docs/` folder
  ([ensui-dev/munix](https://github.com/ensui-dev/munix)); `tools/sync_munix.py` copies them here and CI checks that
  they are unchanged copies.
* **Specifications** (`specs/`): every fact needs a provenance tag ([specs/README.md](specs/README.md)) and its
  source: a TRM chapter, a datasheet section, a measurement with its set-up, or a device-test record.
* **Architecture pages** (`architecture/`): the same, with the marks explained in [architecture/README.md](architecture/README.md). Wrong
  numbers are the most useful thing to report there.
* **Clean-room rule:** no code, and no transliterated control flow, from vendor firmware, decompilations or vendor
  SDKs. Describe behaviour, register sequences and timings in your own words. Do not post vendor firmware images or
  dumps.
* **Plain Markdown:** GitHub-flavoured, relative links between pages, no HTML and no front matter, so each page reads
  the same on github.com and on the site.
* **Sign your commits off** (`git commit -s`), as in the munix repository.
* No firmware files, serial numbers, names or other personal data.
* Text is contributed under CC BY 4.0, tables and snippets under CC0 1.0 ([LICENSE](LICENSE)).

## Build the site locally
```
npm ci
npm run docs:dev
```
CI builds the site, fails on links to missing pages or #anchors (`python3 -I .vitepress/check_links.py`), checks
that `milestones/` matches the munix repository, and publishes to GitHub Pages from `main`.
