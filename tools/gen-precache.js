#!/usr/bin/env node
/* 生成 precache.json 并同步 sw.js 的 VERSION（内容哈希）。
   用法：node tools/gen-precache.js
   改过任何文件后重新运行，旧缓存会随 VERSION 变化自动作废。 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const root = path.join(__dirname, '..');
const SHELL = [
  './', 'index.html', 'manifest.webmanifest', 'css/style.css',
  'js/ai-config.js', 'js/custom.js', 'editor.html', 'js/gen.js', 'js/ai-engine.js', 'js/ai-tools.js', 'js/ai-ui.js', 'js/editor.js', 'js/voice.js', 'js/plaza.js',
  'js/config.js', 'js/data/ai-assets.js', 'js/data/announcements.js',
  'js/data/characters.js', 'js/data/story-bible.js', 'js/dsl.js',
  'js/engine.js', 'icons/apple-touch-icon.png', 'icons/icon-192.png',
  'icons/icon-512.png'
];
const ASSET_DIRS = ['assets', 'audio'];

function walk(dir, out) {
  for (const name of fs.readdirSync(dir).sort()) {
    const p = path.join(dir, name);
    if (fs.statSync(p).isDirectory()) walk(p, out);
    else out.push(path.relative(root, p).split(path.sep).join('/'));
  }
  return out;
}

const assets = [];
for (const d of ASSET_DIRS) {
  const abs = path.join(root, d);
  if (fs.existsSync(abs)) walk(abs, assets);
}
assets.sort();

const hash = crypto.createHash('sha256');
const entries = assets.map((u) => {
  const buf = fs.readFileSync(path.join(root, u));
  hash.update(u); hash.update(buf);
  return { u, s: buf.length };
});
for (const s of SHELL) {
  if (s === './') continue;
  hash.update(s);
  let buf = fs.readFileSync(path.join(root, s));
  if (s === 'js/engine.js') {
    // QYW_BUILD 盖戳行按空值归一化，避免自引用导致哈希不稳定
    buf = Buffer.from(buf.toString('utf8').replace(/var QYW_BUILD='[^']*';/, "var QYW_BUILD='';"));
  }
  hash.update(buf);
}
const version = hash.digest('hex').slice(0, 10);

fs.writeFileSync(path.join(root, 'precache.json'),
  JSON.stringify({ version, shell: SHELL, assets: entries }));

const swPath = path.join(root, 'sw.js');
const sw = fs.readFileSync(swPath, 'utf8');
if (!/const VERSION='[^']*';/.test(sw)) throw new Error('sw.js 里找不到 const VERSION');
fs.writeFileSync(swPath, sw.replace(/const VERSION='[^']*';/, `const VERSION='${version}';`));

const engPath = path.join(root, 'js/engine.js');
const eng = fs.readFileSync(engPath, 'utf8');
if (!/var QYW_BUILD='[^']*';/.test(eng)) throw new Error('engine.js 里找不到 var QYW_BUILD');
fs.writeFileSync(engPath, eng.replace(/var QYW_BUILD='[^']*';/, `var QYW_BUILD='${version}';`));

const total = entries.reduce((a, e) => a + e.s, 0);
console.log(`precache.json: version=${version} shell=${SHELL.length} assets=${entries.length} bytes=${total}`);
