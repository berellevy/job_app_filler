#!/usr/bin/env node
// seed-helper.mjs - load/inspect JAF seed data in a real Chrome that has the extension installed.
//
//   node seed-helper.mjs seed   --ext <dist dir | extension id> [--file jaf-test-seed.json] [--mode replace|merge] [--history] [--dry-run]
//   node seed-helper.mjs export --ext <dist dir | extension id> [--out exported-answers1010.json] [--all]
//   node seed-helper.mjs print-snippet [--file jaf-test-seed.json] [--mode replace|merge]     # DevTools console one-liner
//
// Uses puppeteer-core (resolved from ./node_modules, $PUPPETEER_CORE, or /workspace/cto5-storage-research/node_modules)
// and launches Chrome (--chrome, default /usr/bin/google-chrome) with a throwaway profile unless --profile is given.
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const DIR = path.dirname(fileURLToPath(import.meta.url));

function parseArgs(argv) {
  const out = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith('--')) {
      const k = a.slice(2);
      const next = argv[i + 1];
      if (next === undefined || next.startsWith('--')) out[k] = true; else { out[k] = next; i++; }
    } else out._.push(a);
  }
  return out;
}

async function loadPuppeteer() {
  const req = createRequire(import.meta.url);
  const candidates = [process.env.PUPPETEER_CORE, 'puppeteer-core', 'puppeteer', '/workspace/cto5-storage-research/node_modules/puppeteer-core', '/workspace/cto5-storage-research/node_modules/puppeteer'].filter(Boolean);
  for (const c of candidates) { try { return req(c); } catch {} }
  throw new Error('puppeteer-core not found. npm i puppeteer-core, or set PUPPETEER_CORE=/path/to/puppeteer-core');
}

function readSeed(file) {
  const p = path.isAbsolute(file) ? file : path.resolve(process.cwd(), file);
  const data = JSON.parse(fs.readFileSync(fs.existsSync(p) ? p : path.join(DIR, file), 'utf8'));
  if (!data.answers1010 || !Array.isArray(data.answers1010.store)) throw new Error(file + ' is not an answers1010 seed');
  return data;
}

// Runs INSIDE an extension page (popup.html / service worker) where chrome.storage is available.
function applySeedInExtension({ seed, mode, history }) {
  return (async () => {
    const incoming = seed.answers1010;
    let next;
    if (mode === 'merge') {
      const cur = (await chrome.storage.local.get('answers1010')).answers1010 || { store: [], autoIncrement: 0 };
      const store = cur.store.slice();
      let auto = cur.autoIncrement || 0;
      const keyOf = (r) => JSON.stringify([r.section, r.fieldType, r.fieldName, r.answer]);
      const have = new Set(store.map(([, r]) => keyOf(r)));
      for (const [, r] of incoming.store) {
        if (have.has(keyOf(r))) continue;
        const id = auto++;
        store.push([id, { ...r, id }]);
      }
      next = { store, autoIncrement: auto };
    } else {
      next = incoming;
    }
    const payload = { answers1010: next };
    if (history && seed.applicationHistory) payload.applicationHistory = seed.applicationHistory;
    await chrome.storage.local.set(payload);
    const check = (await chrome.storage.local.get('answers1010')).answers1010;
    return { entries: check.store.length, autoIncrement: check.autoIncrement };
  })();
}

// Branded Google Chrome ignores --load-extension; Chrome for Testing (bundled by puppeteer) supports it.
function defaultChrome() {
  const base = path.join(os.homedir(), '.cache', 'puppeteer', 'chrome');
  if (fs.existsSync(base)) {
    for (const v of fs.readdirSync(base).sort().reverse()) {
      const c = path.join(base, v, 'chrome-linux64', 'chrome');
      if (fs.existsSync(c)) return c;
    }
  }
  return '/usr/bin/google-chrome';
}

async function openExtensionContext(args) {
  const puppeteer = await loadPuppeteer();
  const ext = args.ext;
  if (!ext) throw new Error('--ext <dist dir | extension id> is required');
  const isDir = fs.existsSync(ext) && fs.statSync(ext).isDirectory();
  const profile = args.profile || fs.mkdtempSync(path.join(os.tmpdir(), 'jaf-seed-profile-'));
  const launchArgs = ['--no-sandbox', '--disable-gpu'];
  if (isDir) {
    const abs = path.resolve(ext);
    launchArgs.push('--disable-extensions-except=' + abs, '--load-extension=' + abs);
  }
  const browser = await puppeteer.launch({
    executablePath: args.chrome || defaultChrome(),
    headless: args.headful ? false : true,
    userDataDir: profile,
    args: launchArgs,
  });
  let extId = isDir ? null : ext;
  // Find the extension service worker / background page.
  const deadline = Date.now() + 20000;
  let target;
  while (!target && Date.now() < deadline) {
    target = browser.targets().find((t) => /^(service_worker|background_page)$/.test(t.type()) && t.url().startsWith('chrome-extension://') && (!extId || t.url().includes(extId)));
    if (!target) await new Promise((r) => setTimeout(r, 250));
  }
  let worker = target ? await target.worker() : null;
  if (target) extId = new URL(target.url()).host;
  if (!extId && isDir) {
    // Builds without a background service worker (e.g. some JAF track builds): find the id on chrome://extensions.
    const mgmt = await browser.newPage();
    try {
      await mgmt.goto('chrome://extensions', { waitUntil: 'load', timeout: 10000 });
      const wantName = JSON.parse(fs.readFileSync(path.join(path.resolve(ext), 'manifest.json'), 'utf8')).name;
      extId = await mgmt.evaluate((want) => {
        const mgr = document.querySelector('extensions-manager');
        const list = mgr && mgr.shadowRoot.querySelector('extensions-item-list');
        const items = list ? [...list.shadowRoot.querySelectorAll('extensions-item')] : [];
        const hit = items.find((i) => (i.shadowRoot.querySelector('#name') || {}).textContent?.trim() === want) || items[0];
        return hit ? hit.id : null;
      }, wantName);
    } catch {}
    await mgmt.close();
  }
  if (!extId) { await browser.close(); throw new Error('extension not found; is it loaded? (branded Google Chrome ignores --load-extension; use Chrome for Testing or pass the extension id)'); }
  // Prefer an extension page (popup.html) so it behaves like DevTools on the popup.
  let page = null;
  try {
    page = await browser.newPage();
    const resp = await page.goto('chrome-extension://' + extId + '/popup.html', { waitUntil: 'load', timeout: 10000 });
    if (!resp || !resp.ok()) throw new Error('popup not ok');
  } catch {
    page = null;
  }
  const ctx = page || worker;
  if (!ctx) { await browser.close(); throw new Error('could not open popup.html and no service worker available'); }
  return { browser, ctx, extId, via: page ? 'popup.html' : 'service worker' };
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const cmd = args._[0];
  const file = args.file || 'jaf-test-seed.json';
  const mode = args.mode || 'replace';
  if (!['replace', 'merge'].includes(mode)) throw new Error('--mode must be replace or merge');

  if (cmd === 'print-snippet') {
    const seed = readSeed(file);
    console.log(devtoolsSnippet(seed, mode));
    return;
  }
  if (cmd !== 'seed' && cmd !== 'export') {
    console.log(fs.readFileSync(fileURLToPath(import.meta.url), 'utf8').split('\n').slice(1, 8).join('\n'));
    process.exit(cmd ? 1 : 0);
  }
  const seed = cmd === 'seed' ? readSeed(file) : null;
  if (cmd === 'seed' && args.history) {
    const hp = path.join(DIR, typeof args.history === 'string' ? args.history : 'jaf-sample-history-seed.json');
    seed.applicationHistory = JSON.parse(fs.readFileSync(hp, 'utf8')).applicationHistory;
  }
  if (args['dry-run']) {
    console.log(JSON.stringify({ cmd, file, mode, entries: seed && seed.answers1010.store.length, history: Boolean(seed && seed.applicationHistory) }));
    return;
  }
  const { browser, ctx, extId, via } = await openExtensionContext(args);
  try {
    if (cmd === 'seed') {
      const res = await ctx.evaluate(applySeedInExtension, { seed, mode, history: Boolean(args.history) });
      console.log(JSON.stringify({ ok: true, extId, via, mode, file, ...res }));
      if (!args.keep) console.log('Reload any open job-application tabs so the content script re-reads storage.');
    } else {
      const data = await ctx.evaluate(async (all) => (all ? await chrome.storage.local.get(null) : await chrome.storage.local.get('answers1010')), Boolean(args.all));
      const out = args.out || path.join(process.cwd(), 'exported-answers1010.json');
      fs.writeFileSync(out, JSON.stringify(data, null, 2) + '\n');
      const n = data.answers1010 ? data.answers1010.store.length : 0;
      console.log(JSON.stringify({ ok: true, extId, via, out, entries: n }));
    }
  } finally {
    await browser.close();
  }
}

export function devtoolsSnippet(seed, mode = 'replace') {
  const json = JSON.stringify(seed.answers1010);
  if (mode === 'merge') {
    return "(async()=>{const inc=" + json + ";const cur=(await chrome.storage.local.get('answers1010')).answers1010||{store:[],autoIncrement:0};let auto=cur.autoIncrement||0;const k=r=>JSON.stringify([r.section,r.fieldType,r.fieldName,r.answer]);const have=new Set(cur.store.map(([,r])=>k(r)));for(const[,r]of inc.store){if(have.has(k(r)))continue;const id=auto++;cur.store.push([id,{...r,id}]);}cur.autoIncrement=auto;await chrome.storage.local.set({answers1010:cur});console.log('JAF seeded (merge):',cur.store.length);})()";
  }
  return "(async()=>{await chrome.storage.local.set({answers1010:" + json + "});console.log('JAF seeded:',(await chrome.storage.local.get('answers1010')).answers1010.store.length);})()";
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((e) => { console.error('ERROR', e.message); process.exit(1); });
}
