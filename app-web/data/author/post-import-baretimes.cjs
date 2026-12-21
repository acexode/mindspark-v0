// Cleanup pass: a "\times" written outside $…$ shows as raw code; outside maths it becomes "×". Run from app-web.
const { DatabaseSync } = require("node:sqlite");
const db = new DatabaseSync("data/content.db");
const MATH = /(\$\$[\s\S]*?\$\$|\\\[[\s\S]*?\\\]|\\\([\s\S]*?\\\)|\$[^$]*\$)/;
let n = 0;
function fix(s) {
  return s
    .split(MATH)
    .map((part, i) => (i % 2 ? part : part.replace(/\s*\\times\s*/g, () => (n++, " × "))))
    .join("");
}
function walk(x, key) {
  if (typeof x === "string") return key === "latex" ? x : fix(x);
  if (Array.isArray(x)) return x.map((v) => walk(v, key));
  if (x && typeof x === "object") {
    const o = {};
    for (const k in x) o[k] = walk(x[k], k);
    return o;
  }
  return x;
}
const up = db.prepare("update documents set json=? where kind=? and id=?");
let docs = 0;
db.exec("begin");
for (const r of db.prepare("select kind,id,json from documents where kind = 'questions'").all()) {
  if (!r.json.includes("times")) continue;
  const before = n;
  const o = walk(JSON.parse(r.json));
  if (n > before) {
    docs++;
    up.run(JSON.stringify(o), r.kind, r.id);
  }
}
db.exec("commit");
console.log("bare \\times replaced with ×:", n, "docs", docs);
