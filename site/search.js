// The website's search. It loads two lists (made by tools/make_search.py); the third and largest only when asked for, or when the others have nothing. It looks through them here: nothing typed leaves the computer.
(() => {
const $ = id => document.getElementById(id), q = $("q"), out = $("found"), say = $("say"), start = $("start");
const SMALL = new Set("a an and are at be by can do does for from how i if in is it me my of on or that the this to what when where which who why will with you your".split(" "));
const SAME = { license: "licence", licensed: "licence", color: "colour", colors: "colour", centre: "center", customize: "choose", customise: "choose" };
const LISTS = [["site", "On the website"], ["docs", "In the docs"], ["architecture", "In the Architecture chapters"]];
const DEEP = "architecture"; let deep = false;   // deep: its list is wanted
const FEW = 6; let lists = {}, failed = {}, all = {};
const plain = s => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
const safe = s => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
// a word is found at the start of a word; "apps" finds app and apps, but not "appear"
const pattern = w => w.length > 3 && /[^s]s$/.test(w) ? `(?<![a-z0-9])${safe(w.slice(0, -1))}(?:s|(?![a-z0-9]))` : `(?<![a-z0-9])${safe(w)}` + (w.length < 2 ? "(?![a-z0-9])" : "");   // one letter alone is a word: C
const words = s => { const l = [...new Set(plain(s).match(/[a-z0-9][a-z0-9_.+-]*/g) || [])].map(w => w.replace(/[.+-]+$/, "")).map(w => Object.hasOwn(SAME, w) ? SAME[w] : w), k = l.filter(w => !SMALL.has(w)); return k.length ? k : l; };
const WEIGHT = { "": 6, Overview: 4, Specifications: 2, Community: 2, "Milestones and tests": 0 };

function read(kind, d) {
  const seen = new Map();
  lists[kind] = d.parts.map(([p, id, head, text], n) => { const [url, name, where] = d.pages[p]; const first = !seen.has(p); seen.set(p, 1);
    return { url: url + (id && !first ? "#" + id : ""), name, where, head: head || name, first, text, h: plain(head), t: plain(text), n: plain(name), at: n, page: kind + p }; });
}
function find(list, ws, some) {   // some: not every word has to occur; a rare word counts more than a common one
  const rare = w => { const r = new RegExp(pattern(w)); return 1 / (1 + list.filter(s => r.test(s.h) || r.test(s.t)).length); };
  const value = some && ws.map(rare), most = some && Math.max(...value), whole = ws.join(" ");
  const tests = ws.map(w => ({ any: new RegExp(pattern(w)), whole: new RegExp(`(?<![a-z0-9])${safe(w)}(?![a-z0-9])`) })), hits = [];
  for (const s of list) {
    let score = 0, here = 0;
    for (const [i, { any, whole }] of tests.entries()) {
      const h = any.test(s.h), t = any.test(s.t), n = any.test(s.n);
      if (!h && !t && !n) { if (some) continue; score = -1; break; }
      here += h || t ? 1 : 0; score += (some ? value[i] / most : 1) * ((h ? whole.test(s.h) ? 14 : 8 : 0) + (n ? whole.test(s.n) ? 6 : 3 : 0) + (t ? whole.test(s.t) ? 3 : 1 : 0));
    }
    if (score > 0 && here) hits.push([score + (WEIGHT[s.where] ?? 0) + (s.first && s.n === s.h ? 1 : 0) + (s.h === whole ? 12 : 0), s]);
  }
  return hits.sort((a, b) => b[0] - a[0] || a[1].at - b[1].at).map(x => x[1]);
}
// a slip of the finger: the nearest word that does occur
function near(a, b, max) {
  if (Math.abs(a.length - b.length) > max) return 9;
  let p2 = [], p = [...Array(b.length + 1).keys()];
  for (let i = 1; i <= a.length; i++) { const c = [i]; for (let j = 1; j <= b.length; j++) { c[j] = Math.min(p[j] + 1, c[j - 1] + 1, p[j - 1] + (a[i - 1] !== b[j - 1])); if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) c[j] = Math.min(c[j], p2[j - 2] + 1); } p2 = p; p = c; }
  return p[b.length];
}
let vocabulary;
function mend(w) {
  if (w.length < 4 || /\d/.test(w)) return w;
  if (!vocabulary) { vocabulary = new Map(); for (const l of Object.values(lists)) for (const s of l) for (const x of (s.h + " " + (s.where ? "" : s.t)).match(/[a-z]{4,}/g) || []) vocabulary.set(x, (vocabulary.get(x) || 0) + 1); }
  const max = w.length > 7 ? 2 : 1; let best = [max + 1, 0, w];
  for (const [x, n] of vocabulary) { const d = near(w, x, max); if (d < best[0] || d === best[0] && d <= max && n > best[1]) best = [d, n, x]; }
  return best[2];
}
const known = w => { const r = new RegExp(pattern(w)); return Object.values(lists).some(l => l.some(s => r.test(s.h) || r.test(s.t) || r.test(s.n))); };

const make = (tag, cls, ...inside) => { const e = document.createElement(tag); if (cls) e.className = cls; e.append(...inside); return e; };
function marked(text, ws) {
  const r = new RegExp(ws.map(pattern).join("|"), "g"), low = plain(text), out = []; let at = 0;
  if (low.length !== text.length) return [text];
  for (const m of low.matchAll(r)) { out.push(text.slice(at, m.index), make("mark", "", text.slice(m.index, m.index + m[0].length))); at = m.index + m[0].length; }
  out.push(text.slice(at)); return out;
}
function extract(s, ws) {
  const m = new RegExp(ws.map(pattern).join("|")).exec(s.t), at = m && s.t.length === s.text.length ? m.index : 0;
  let a = Math.max(0, at - 60), b = Math.min(s.text.length, a + 170);
  if (a) a = s.text.indexOf(" ", a) + 1; if (b < s.text.length) b = Math.max(a, s.text.lastIndexOf(" ", b));
  return marked((a ? "… " : "") + s.text.slice(a, b) + (b < s.text.length ? " …" : ""), ws);
}
function result(s, ws) {
  const cut = s.head.lastIndexOf(" ") + 1, a = make("a", "in", s.head.slice(0, cut), make("span", "nw", s.head.slice(cut))); a.href = s.url;
  const path = [s.where || (s.head === s.name ? "" : s.name), s.where && s.head !== s.name ? s.name : ""].filter(Boolean).join(" › ");
  return make("li", "", make("p", "go", a), ...(path ? [make("p", "path", path)] : []), make("p", "s", ...extract(s, ws)));
}
function show() {
  const text = q.value.trim(), done = LISTS.every(([k]) => lists[k] || failed[k] || k === DEEP && !deep); let ws = words(text);
  history.replaceState(null, "", text ? "#q=" + encodeURIComponent(text) : location.pathname);
  document.title = (text ? text + " | " : "") + "Search MUNIX"; out.replaceChildren(); start.hidden = ws.length > 0;
  if (!ws.length) { say.textContent = ""; return; }
  if (done && !deep && !LISTS.some(([k]) => lists[k] && find(lists[k], ws).length)) { load(DEEP); return; }   // nothing there: the last list too
  let note = "";
  if (done) { const m = ws.map(w => known(w) ? w : mend(w)); if (m.join() !== ws.join()) { note = `Nothing contains “${ws.filter((w, i) => w !== m[i]).join(" ")}”. These are for “${m.join(" ")}”.`; ws = m; } }
  let n = 0;
  for (const [kind, title] of LISTS) {
    if (failed[kind]) { out.append(make("p", "", `${title}: this list couldn't be loaded. Please load the page again.`)); continue; }
    if (!lists[kind]) continue;
    let hits = find(lists[kind], ws), close = false;
    // a whole question rarely stands there word for word: then the closest pages of the website
    if (!hits.length && ws.length > 1 && kind === "site") { hits = find(lists[kind], ws, true).slice(0, FEW); close = hits.length > 0; }
    n += hits.length; if (!hits.length) continue;
    // the first results come from different pages: at most two of one page
    const per = {}, top = hits.filter(s => (per[s.page] = (per[s.page] || 0) + 1) <= 2).slice(0, FEW), rest = hits.filter(s => !top.includes(s));
    const list = make("ul", "res", ...top.map(s => result(s, ws))), part = make("section", "", make("h2", "", title), ...(close ? [make("p", "s", "No page has all of these words. These come closest.")] : []), list);
    if (rest.length) { const b = make("button", "more"); b.type = "button"; let at = 0; const name = () => b.textContent = `Show ${Math.min(20, rest.length - at)} more of ${rest.length - at}`; name();
      b.onclick = () => { const next = rest.slice(at, at + 20).map(s => result(s, ws)); at += next.length; list.append(...next); next[0].querySelector("a").focus(); if (at < rest.length) name(); else b.remove(); }; part.append(b); }
    out.append(part);
  }
  if (done && !deep) { const b = make("button", "more"); b.type = "button"; b.textContent = "Search the Architecture chapters too"; b.onclick = () => { load(DEEP); say.tabIndex = -1; say.focus(); }; out.append(make("section", "", make("h2", "", LISTS.find(l => l[0] === DEEP)[1]), b)); }
  say.textContent = note + (note ? " " : "") + (n ? `${n} ${n === 1 ? "result" : "results"}${done ? "" : ", still looking …"}` : done ? `Nothing found for “${text}”. Try one word, or a shorter one.` : "Looking …");
  if (!n && done) start.hidden = false;
}
let wait; q.addEventListener("input", () => { clearTimeout(wait); wait = setTimeout(show, 120); });
$("form").addEventListener("submit", e => { e.preventDefault(); clearTimeout(wait); show(); q.blur(); out.querySelector("a")?.focus({ preventScroll: true }); });
const asked = () => { const m = /[#&]q=([^&]*)/.exec(location.hash); try { return m ? decodeURIComponent(m[1]) : ""; } catch { return ""; } };
addEventListener("hashchange", () => { q.value = asked(); show(); });
q.value = asked(); show(); if (!q.value) q.focus();
async function load(kind) {
  if (kind === DEEP) { if (deep) return; deep = true; show(); }
  try { const r = await fetch(`/search-${kind}.json`); if (!r.ok) throw 0; read(kind, await r.json()); } catch { failed[kind] = 1; }
  vocabulary = null; if (q.value.trim()) show();
}
(async () => { for (const [kind] of LISTS) if (kind !== DEEP) await load(kind); })();
})();
