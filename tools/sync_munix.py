#!/usr/bin/env python3
# SPDX-License-Identifier: CC0-1.0
"""Copy the munix repo's docs/*.md into milestones/ (the master copy stays in munix, next to the code).

Usage: python3 -I tools/sync_munix.py MUNIX_CLONE [--at COMMIT] | MUNIX_CLONE --check
  - the pages are read from COMMIT (default: the clone's HEAD), and milestones/COMMIT.txt records which one it was;
  - each page keeps its text; the leading HTML SPDX comments become one plain-text licence line
    (the site renders no HTML), and links to files outside munix/docs point to the file on GitHub;
  - milestones/README.md (the folder index) is generated from the pages' first headings;
  - --check: change nothing (used by CI, with a full clone of munix's main branch). Exit 1 if milestones/ isn't what a
    sync of the recorded commit writes, so a page changed by hand is noticed, or if that commit isn't in the clone's
    HEAD. Pages that changed in munix since then are only named.
"""
import os
import posixpath
import re
import subprocess
import sys

CODE = "https://github.com/ensui-dev/munix"
HERE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(HERE, "milestones")
COMMIT = os.path.join(OUT, "COMMIT.txt")
LINK = re.compile(r"\]\(([^)\s]+)\)")


# Groups of the folder index, in order. A page that is in none of them is listed under "Other", so it cannot get lost.
GROUPS = [
    ("Build and project", "building new-firmware builder releases owners bugs ui_backlog design_review device_queue"),
    ("The player", "ap30-player t23 t19 t18 t17 t21 t16"),
    ("Apps and services", "m10b t29 m10a m11a m11b t26"),
    ("Kernel and core B", "t0 m2 m3 m3b t31 t32 t34 autorun t39 t41"),
    ("Audio", "m7a m7b m7c m7d m8a m8b m9 m12a t24"),
    ("Storage, settings and USB", "m6a m6b t11 t25 t28 t30 t33 t40 m12b m13a"),
    ("Display, keys and power", "m4 m4d m4n t13 m5 m5b t12 t14 t15"),
    ("Measurements and Bluetooth", "t10 t22 t35 t38 t42 t43 t44 t45 t46 t47 t49 testlog t20 t27 t36 t37"),
]


def rank(f):
    return "0" if f == "building.md" else "1" if f == "t0.md" else "2" + f


def convert(name, text):
    lines = text.split("\n")
    lic = "GPL-2.0-only"
    while lines and lines[0].startswith("<!--"):
        m = re.search(r"SPDX-License-Identifier:\s*(\S+)", lines[0])
        if m:
            lic = m.group(1)
        lines.pop(0)
    body = "\n".join(lines).lstrip("\n")

    def fix(m):
        href = m.group(1)
        if re.match(r"^[a-z]+:|^#|^/", href):
            return m.group(0)
        path, _, frag = href.partition("#")
        target = posixpath.normpath(posixpath.join("docs", path))
        if target.startswith("docs/") and target.endswith(".md"):
            return m.group(0)                    # another page: stays relative
        kind = "tree" if path.endswith("/") or "." not in posixpath.basename(target) else "blob"
        return "](%s/%s/main/%s%s)" % (CODE, kind, target, "#" + frag if frag else "")

    body = LINK.sub(fix, body)
    title, _, rest = body.partition("\n")
    note = ("> Copied from the munix repository, [`docs/%s`](%s/blob/main/docs/%s) (%s); edit it there."
            % (name, CODE, name, lic))
    return "%s\n\n%s\n%s" % (title, note, rest if rest.startswith("\n") else "\n" + rest)


def index(pages):
    out = ["# Milestones and test procedures", "",
           "Each MUNIX milestone ends with a test image and a written procedure: what the image does, how to flash and",
           "run it on an AP30, what passes, and the record of every device run. The pages are copied from the munix",
           "repository's `docs/` folder; the run records themselves are in",
           "[`tests/results/`](%s/tree/main/tests/results)." % CODE, "",
           "**Before running any of them on a device**, read [Building](building.md) and [T0](t0.md), and have a",
           "working recovery path (https://ap30.ensui.dev/guides/recovery).", "",
           ]
    title = {}
    for name, text in pages:
        h = re.match(r"#\s+(.+)", text)
        title[name[:-3]] = (h.group(1) if h else name).replace("|", "\\|")
    groups = [(g, names.split()) for g, names in GROUPS]
    listed = {n for _, names in groups for n in names}
    groups.append(("Other", [n for n in title if n not in listed]))
    for g, names in groups:
        names = [n for n in names if n in title]
        if names:
            out += ["## " + g, "", "| Page | Title |", "|---|---|"]
            out += ["| [%s](%s.md) | %s |" % (n, n, title[n]) for n in names] + [""]
    while out[-1] == "":
        out.pop()
    return "\n".join(out) + "\n"


def git(repo, *args, ok=False):
    r = subprocess.run(["git", "-C", repo, *args], capture_output=True)
    if r.returncode and not ok:
        sys.exit("git %s: %s" % (" ".join(args), r.stderr.decode("utf-8", "replace").strip()))
    return r


def recorded():
    try:
        with open(COMMIT, encoding="utf-8") as fh:
            m = re.fullmatch(r"([0-9a-f]{40})\n", fh.read())
    except FileNotFoundError:
        m = None
    if not m:
        sys.exit("milestones/COMMIT.txt doesn't name the munix commit the pages were copied from")
    return m.group(1)


def main():
    args = sys.argv[1:]
    check = "--check" in args
    if check:
        args.remove("--check")
    at = "HEAD"
    if len(args) == 3 and args[1] == "--at" and not check:
        at = args.pop()
        args.pop()
    if len(args) != 1:
        sys.exit(__doc__)
    repo = args[0]
    if check:
        at = recorded()
        if git(repo, "merge-base", "--is-ancestor", at, "HEAD", ok=True).returncode:
            sys.exit("milestones/ was copied from %s, which isn't on munix's main branch" % at)
    commit = git(repo, "rev-parse", "--verify", at + "^{commit}").stdout.decode().strip()
    listed = git(repo, "ls-tree", "-z", "--name-only", commit, "docs/").stdout.decode("utf-8").split("\0")
    names = sorted((os.path.basename(f) for f in listed if f.endswith(".md")), key=rank)
    want = {}
    pages = []
    for n in names:
        t = convert(n, git(repo, "show", "%s:docs/%s" % (commit, n)).stdout.decode("utf-8"))
        want[n] = t
        pages.append((n, t))
    want["README.md"] = index(pages)
    have = {f for f in os.listdir(OUT) if f.endswith(".md")} if os.path.isdir(OUT) else set()
    diff = sorted(n for n in want if n not in have or open(os.path.join(OUT, n), encoding="utf-8").read() != want[n])
    extra = sorted(have - set(want))
    if check:
        for n in diff + extra:
            print("not as in munix %s: milestones/%s" % (commit[:7], n))
        newer = git(repo, "diff", "--name-only", commit, "HEAD", "--", "docs/*.md").stdout.decode().split()
        if newer:
            print("note: changed in munix since %s: %s" % (commit[:7], " ".join(newer)))
        sys.exit(1 if diff or extra else 0)
    os.makedirs(OUT, exist_ok=True)
    for n in diff:
        with open(os.path.join(OUT, n), "w", encoding="utf-8") as fh:
            fh.write(want[n])
    for n in extra:
        os.remove(os.path.join(OUT, n))
    with open(COMMIT, "w", encoding="utf-8") as fh:
        fh.write(commit + "\n")
    print("milestones/: %d written, %d removed, %d pages, from munix %s" % (len(diff), len(extra), len(names), commit[:7]))


if __name__ == "__main__":
    main()
