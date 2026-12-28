// SPDX-License-Identifier: GPL-2.0-only
// Copyright (c) the MUNIX contributors
// Makes a firmware on the user's own computer: MUNIX's own tools (Python) in the browser, on ready-made parts.
import { loadPyodide } from "./engine/pyodide.mjs";

// How much of the tools has arrived, counted as they come in. ALL is filled in when the site is made.
const ALL = 12971072, load = self.fetch.bind(self);
let got = 0, told = -1;
const say = (step, part) => postMessage({ step, part });
self.fetch = async (...ask) => {
  const r = await load(...ask);
  if (!r.ok || !r.body) return r;
  // read here and handed on whole: a Response made from a stream doesn't start WebAssembly in every browser
  const from = r.body.getReader(), parts = [];
  for (let p; !(p = await from.read()).done;) {
    parts.push(p.value); got += p.value.byteLength;
    const now = Math.min(100, Math.floor(got / ALL * 100));
    if (now > told) { told = now; say(now < 100 ? "load" : "start", now / 100); }
  }
  const type = r.headers.get("Content-Type") || "";
  return new Response(await new Blob(parts, { type }).arrayBuffer(), { status: r.status, headers: { "Content-Type": type } });
};
// Pyodide only logs a failed start and then waits for ever: start it the plain way, and pass a failure on
let fail = () => {};
WebAssembly.instantiateStreaming = async (r, imports) => {
  try { return await WebAssembly.instantiate(await (await r).arrayBuffer(), imports); }
  catch (e) { fail(e); throw e; }
};

let ready = null;
async function start() {
  got = 0; told = -1;
  const failed = new Promise((_, no) => { fail = no; });
  const [py, pack] = await Promise.race([failed, Promise.all([loadPyodide({ indexURL: new URL("./engine/", import.meta.url).href }),
    fetch("parts.zip").then(r => { if (!r.ok) throw new Error("The parts could not be loaded."); return r.arrayBuffer(); })])]);
  py.unpackArchive(pack, "zip", { extractDir: "/munix" });
  await py.runPythonAsync("import sys; sys.path.insert(0, '/munix/builder'); import core, web; b = core.Builder('/munix')");
  return py;
}
onmessage = async ({ data: { id, base, without, early } }) => {
  try {
    ready ??= start();
    const py = await ready;
    if (early) return;
    say("make");
    py.globals.set("ask", JSON.stringify([base, without]));
    const r = JSON.parse(py.runPython(`
import json
try:
    out = web.image(b, *json.loads(ask))
except core.Refused as e:
    out = {"error": " ".join(e.reasons)}
json.dumps(out)`));
    if (r.error) return postMessage({ id, error: r.error });
    const data = py.FS.readFile(r.path);
    postMessage({ id, name: r.name, sha256: r.sha256, figures: [r["program code"], r["permanent memory"]], data: data.buffer }, [data.buffer]);
  } catch (e) {
    ready = null;                                // the next try starts afresh
    if (early) return say("load", 0);            // (nobody is waiting yet)
    postMessage({ id, error: "Something went wrong while making it. (" + String(e.message || e).trim().split("\n").pop() + ")" });
  }
};
