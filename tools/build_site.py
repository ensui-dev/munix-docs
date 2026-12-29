# SPDX-License-Identifier: CC0-1.0
"""Puts munix.ensui.dev together in one folder: the pages in site/ at the top, the docs under /docs/, and a forwarding page at
every address the docs had before. Usage: build_site.py OUT [--munix CHECKOUT] [--docs BUILT]
--munix: a full clone of the munix repository, to check that the builder's parts come from its main branch.
--docs:  docs that are built already, instead of building them."""
import argparse, hashlib, html, os, re, shutil, subprocess, sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
sys.dont_write_bytecode = True
import make_search  # noqa: E402

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SITE = "https://munix.ensui.dev"
MODULES = os.path.join(ROOT, "node_modules")
FONTS = os.path.join(MODULES, "vitepress/dist/client/theme-default/fonts")
ENGINE = ("pyodide.mjs", "pyodide.asm.mjs", "pyodide.asm.wasm", "pyodide-lock.json", "python_stdlib.zip")


def parts(site, munix):
    """site/PARTS.txt says what parts.zip is: the sum has to fit, and the commit has to be on munix's main branch"""
    with open(os.path.join(site, "PARTS.txt"), encoding="utf-8") as f:
        said = dict(re.findall(r"^(commit|sha256) ([0-9a-f]+)$", f.read(), re.M))
    with open(os.path.join(site, "parts.zip"), "rb") as f:
        if hashlib.sha256(f.read()).hexdigest() != said["sha256"]:
            sys.exit("parts.zip isn't the file PARTS.txt describes")
    if munix:
        git = lambda *a: subprocess.run(["git", "-C", munix, *a], capture_output=True, text=True)
        if git("merge-base", "--is-ancestor", said["commit"], "HEAD").returncode:
            sys.exit(f"parts.zip was made from {said['commit']}, which isn't on munix's main branch")
        behind = git("rev-list", "--count", said["commit"] + "..HEAD").stdout.strip()
        if behind != "0":
            print(f"note: the builder's parts are {behind} commits behind munix's main branch")


def forward(out):
    n = 0
    for d, _, files in os.walk(os.path.join(out, "docs")):
        for name in files:
            old = os.path.relpath(os.path.join(d, name), os.path.join(out, "docs"))
            if not name.endswith(".html") or old in ("index.html", "404.html"):
                continue
            path = os.path.join(out, old)
            if os.path.exists(path):
                sys.exit(f"{old} is a page of the website, so the docs' old address can't forward")
            url = html.escape(re.sub(r"(^|/)index$", r"\1", "/docs/" + old[:-5]))
            os.makedirs(os.path.dirname(path), exist_ok=True)
            with open(path, "w", encoding="utf-8") as f:
                f.write(f'<!DOCTYPE html>\n<html lang="en"><head><meta charset="utf-8"><title>Moved</title>\n<link rel="canonical" href="{SITE}{url}">\n'
                        f'<script>location.replace("{url}" + location.search + location.hash)</script>\n'
                        f'<noscript><meta http-equiv="refresh" content="0; url={url}"></noscript></head>\n'
                        f'<body><p>This page has moved to <a href="{url}">{SITE}{url}</a>.</p></body></html>\n')
            n += 1
    return n


def links(out, pages):
    bad = []
    for page in pages:
        with open(os.path.join(out, page), encoding="utf-8") as f:
            text = re.sub(r"<script.*?</script>", "", f.read(), flags=re.S)
        for link in re.findall(r'(?:href|src)="([^"]+)"', text):
            if re.match(r"[a-z]+:|#", link):
                continue
            path, _, anchor = link.partition("#")
            tries = [out + path, out + path + ".html", os.path.join(out + path, "index.html")]
            hit = next((t for t in tries if os.path.isfile(t)), None) if path.startswith("/") else None
            if not hit:
                bad.append(f"{page}: {link}")
            elif anchor and path != "/builder":          # (the builder reads its anchors itself)
                with open(hit, encoding="utf-8") as f:
                    if f'id="{anchor}"' not in f.read():
                        bad.append(f"{page}: {link} (no such section)")
    return bad


def main():
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("out"); ap.add_argument("--munix"); ap.add_argument("--docs"); ap.add_argument("--site", default=os.path.join(ROOT, "site"))
    a = ap.parse_args()
    out = os.path.abspath(a.out)
    if os.path.exists(out):
        sys.exit(f"{a.out} exists already")
    parts(a.site, a.munix)
    shutil.copytree(a.site, out)
    if a.docs:
        shutil.copytree(a.docs, os.path.join(out, "docs"))
    else:
        r = subprocess.run(["npx", "vitepress", "build", "--outDir", os.path.join(out, "docs")], cwd=ROOT, text=True,
                           env=os.environ | {"DOCS_BASE": "/docs/"}, stdout=subprocess.PIPE, stderr=subprocess.STDOUT)
        if r.returncode or re.search(r"\w*Error\b|\[Vue warn\]", r.stdout):   # (an error in a page doesn't stop VitePress)
            sys.exit("the docs' build has errors:\n" + r.stdout[-4000:])
    subprocess.run([sys.executable, "-I", os.path.join(ROOT, ".vitepress/check_links.py"), os.path.join(out, "docs"), "/docs/"], check=True)
    for kind in ("latin", "latin-ext"):
        os.makedirs(os.path.join(out, "fonts"), exist_ok=True)
        shutil.copyfile(os.path.join(FONTS, f"inter-roman-{kind}.woff2"), os.path.join(out, "fonts", f"inter-roman-{kind}.woff2"))
    os.makedirs(os.path.join(out, "engine"))
    for name in ENGINE:
        shutil.copyfile(os.path.join(MODULES, "pyodide", name), os.path.join(out, "engine", name))
    pages = [p for p in sorted(os.listdir(out)) if p.endswith(".html")]
    make_search.make(out)
    print(f"{forward(out)} forwarding pages")
    bad = links(out, pages)
    if bad:
        sys.exit("links that lead nowhere:\n" + "\n".join(bad))
    print(f"{len(pages)} pages, every link leads somewhere")


if __name__ == "__main__":
    main()
