# SPDX-License-Identifier: CC0-1.0
"""What the website's search page looks through: every section of every page, the website's and the docs', from the finished HTML.
Usage: make_search.py OUT (the folder build_site.py makes; it calls this). Writes OUT/search-site.json, OUT/search-docs.json and
OUT/search-architecture.json (the long technical chapters, a list of their own: the page loads it last, so that the others are there
sooner): {"pages": [[address, name, where]], "parts": [[page, id, heading, text]]}. The visitor's browser does the searching."""
import json, os, re, sys
from html.parser import HTMLParser

FOLDERS = {"overview": "Overview", "specs": "Specifications", "milestones": "Milestones and tests", "community": "Community"}
DEEP = "/docs/architecture/"
SKIP = {"script", "style", "svg", "nav", "footer", "noscript", "button", "template"}
VOID = {"area", "br", "col", "hr", "img", "input", "link", "meta", "source", "wbr"}
HEADS = {"h1", "h2", "h3", "dt"}
BLOCKS = HEADS | {"p", "li", "div", "td", "th", "tr", "dd", "pre", "ul", "ol", "table", "section", "label", "b", "span", "br"}


class Sections(HTMLParser):
    """the text of a page, cut at every heading; `inside`: only below an element of this class"""
    def __init__(self, inside=None):
        super().__init__()
        self.inside, self.stack, self.found = inside, [], [["", "", ""]]
        self.head = None

    def off(self):
        return any(s for _, s, _ in self.stack) or (self.inside and not any(i for _, _, i in self.stack))

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        if tag in VOID:
            self.space()
            return
        cls = (a.get("class") or "").split()
        self.stack.append((tag, tag in SKIP or a.get("aria-hidden") == "true" or "header-anchor" in cls or "mermaid-diagram" in cls,
                           self.inside in cls))
        if tag in HEADS and not self.off():
            self.found.append([a.get("id", ""), "", ""])
            self.head = len(self.stack)
        elif tag in BLOCKS:
            self.space()

    def handle_endtag(self, tag):
        while self.stack:
            t, _, _ = self.stack.pop()
            if self.head and len(self.stack) < self.head:
                self.head = None
            if t == tag:
                break
        if tag in BLOCKS:
            self.space()

    def space(self):
        if not self.off():
            self.found[-1][1 if self.head else 2] += " "

    def handle_data(self, data):
        if not self.off():
            self.found[-1][1 if self.head else 2] += data

    def sections(self):
        tidy = lambda s: re.sub(r"\s+", " ", s.replace("\u200b", "")).strip()
        return [(i, tidy(h), tidy(t)) for i, h, t in self.found if tidy(h) or tidy(t)]


def read(path, inside=None):
    with open(path, encoding="utf-8") as f:
        text = f.read()
    p = Sections(inside)
    p.feed(text)
    return text, p.sections()


def collect(entries):
    pages, parts = [], []
    for address, name, where, sections in entries:
        for i, head, text in sections:
            parts.append([len(pages), i, head, text])
        pages.append([address, name, where])
    return {"pages": pages, "parts": parts}


def website(out):
    """the pages at the top; their names are the menu's"""
    with open(os.path.join(out, "index.html"), encoding="utf-8") as f:
        menu = re.search(r"<nav.*?</nav>", f.read(), re.S)[0]
    names = {h: re.sub("<[^>]+>", "", b or t) for h, b, t in re.findall(r'<a href="(/[a-z]*)"[^>]*>(?:<b>(.*?)</b>.*?|([^<]*))</a>', menu, re.S)}
    names["/"] = "Start page"
    for f in sorted(os.listdir(out)):
        address = "/" + ("" if f == "index.html" else f[:-5])
        if f.endswith(".html") and f not in ("404.html", "search.html"):
            if address not in names:
                sys.exit(f"{f} isn't in the menu, so the search has no name for it")
            sections = read(os.path.join(out, f))[1]
            if address == "/builder":            # (it reads its anchors itself: they choose a firmware)
                sections = [("", h, t) for _, h, t in sections]
            yield address, names[address], "", sections


def docs(out):
    top = os.path.join(out, "docs")
    for d, dirs, files in os.walk(top):
        dirs.sort()
        for f in sorted(files):
            path = os.path.relpath(os.path.join(d, f), top)
            if not f.endswith(".html") or path == "404.html":
                continue
            _, sections = read(os.path.join(d, f), "vp-doc")
            if not sections:
                sys.exit(f"docs/{path}: the search finds no text in it")
            name = next((h for _, h, _ in sections if h), path)
            folder = path.split("/")[0] if "/" in path else ""
            yield "/docs/" + re.sub(r"(^|/)index$", r"\1", path[:-5]), name, FOLDERS.get(folder, folder.capitalize()), sections


def make(out):
    of_docs = list(docs(out))
    deep = [e for e in of_docs if e[0].startswith(DEEP)]
    for name, entries in (("site", website(out)), ("docs", [e for e in of_docs if not e[0].startswith(DEEP)]), ("architecture", deep)):
        data = collect(entries)
        with open(os.path.join(out, f"search-{name}.json"), "w", encoding="utf-8") as f:
            json.dump(data, f, ensure_ascii=False, separators=(",", ":"))
        print(f"search: {len(data['pages'])} pages, {len(data['parts'])} sections ({name})")


if __name__ == "__main__":
    make(sys.argv[1])
