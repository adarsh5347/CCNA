#!/usr/bin/env node
/**
 * Contract diff: extracts every ID, class and data-* name referenced by index.html and assets/js/**
 * from a git ref (default HEAD) and from the working tree, then reports names that disappeared.
 * Usage: node tools/tests/contract_diff.mjs [baseRef]
 */
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const baseRef = process.argv[2] || "HEAD";

function gitList() {
  const out = execFileSync("git", ["ls-tree", "-r", "--name-only", baseRef, "--", "index.html", "assets/js"], { cwd: ROOT, encoding: "utf8" });
  return out.split(/\r?\n/).filter((f) => f && (f === "index.html" || f.endsWith(".js")));
}
function walk(dir, acc = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, acc);
    else if (e.name.endsWith(".js")) acc.push(p);
  }
  return acc;
}
function workingList() {
  return ["index.html", ...walk(path.join(ROOT, "assets/js")).map((p) => path.relative(ROOT, p).split(path.sep).join("/"))];
}

const camelToKebab = (s) => s.replace(/[A-Z]/g, (m) => "-" + m.toLowerCase());

function extract(text, into) {
  let m;
  const idRe = /\bid\s*=\s*["']([A-Za-z][\w:-]*)["']/g;
  while ((m = idRe.exec(text))) into.ids.add(m[1]);
  const byIdRe = /(?:getElementById|byId)\(\s*["'`]([A-Za-z][\w:-]*)["'`]\s*\)/g;
  while ((m = byIdRe.exec(text))) into.ids.add(m[1]);
  const clsRe = /\bclass\s*=\s*["']([^"']*)["']/g;
  while ((m = clsRe.exec(text))) m[1].split(/\s+/).forEach((c) => { if (c && !c.includes("${") && /^-?[A-Za-z_][\w-]*$/.test(c)) into.classes.add(c); });
  const clRe = /classList\.(?:add|remove|toggle|contains|replace)\(([^)]*)\)/g;
  while ((m = clRe.exec(text))) (m[1].match(/["'`]([A-Za-z_][\w-]*)["'`]/g) || []).forEach((q) => into.classes.add(q.slice(1, -1)));
  const qsRe = /querySelector(?:All)?\(\s*(["'`])((?:\\.|(?!\1).)*)\1/g;
  while ((m = qsRe.exec(text))) {
    const sel = m[2];
    (sel.match(/\.[A-Za-z_][\w-]*/g) || []).forEach((c) => into.classes.add(c.slice(1)));
    (sel.match(/#[A-Za-z][\w-]*/g) || []).forEach((c) => into.ids.add(c.slice(1)));
    (sel.match(/\[data-[\w-]+/g) || []).forEach((d) => into.data.add(d.slice(1)));
  }
  const dataRe = /\bdata-[a-z][a-z0-9-]*/g;
  while ((m = dataRe.exec(text))) into.data.add(m[0]);
  const dsRe = /dataset\.([A-Za-z][A-Za-z0-9]*)/g;
  while ((m = dsRe.exec(text))) into.data.add("data-" + camelToKebab(m[1]));
}

function collect(files, reader) {
  const into = { ids: new Set(), classes: new Set(), data: new Set() };
  for (const f of files) {
    try { extract(reader(f), into); } catch { /* file absent on one side */ }
  }
  return into;
}

const before = collect(gitList(), (f) => execFileSync("git", ["show", `${baseRef}:${f}`], { cwd: ROOT, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 }));
const after = collect(workingList(), (f) => fs.readFileSync(path.join(ROOT, f), "utf8"));

let removed = 0;
const report = {};
for (const k of ["ids", "classes", "data"]) {
  const gone = [...before[k]].filter((x) => !after[k].has(x)).sort();
  const added = [...after[k]].filter((x) => !before[k].has(x)).sort();
  report[k] = { before: before[k].size, after: after[k].size, removed: gone, added };
  removed += gone.length;
}
console.log(JSON.stringify({ baseRef, summary: Object.fromEntries(Object.entries(report).map(([k, v]) => [k, { before: v.before, after: v.after, removed: v.removed.length, added: v.added.length }])), removed: Object.fromEntries(Object.entries(report).map(([k, v]) => [k, v.removed])), added: Object.fromEntries(Object.entries(report).map(([k, v]) => [k, v.added])) }, null, 2));
process.exit(removed === 0 ? 0 : 1);
