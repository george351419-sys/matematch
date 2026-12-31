// 用 CDP 验证 PWA：manifest、SW 注册、缓存内容、离线可用、控制台错误、截图。
import {spawn} from 'node:child_process';
import {writeFile} from 'node:fs/promises';

const URL_APP = process.argv[2] || 'http://127.0.0.1:4173/matematch/';
const PORT = 9333;
const chrome = spawn('/usr/local/bin/chromium', [
  '--headless=new', '--no-sandbox', '--disable-gpu', '--hide-scrollbars',
  `--remote-debugging-port=${PORT}`, '--window-size=390,844',
  '--user-data-dir=/tmp/cdplive', 'about:blank',
], {stdio: 'ignore'});

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
await sleep(2500);

const list = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
const target = list.find((t) => t.type === 'page');
const ws = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((res) => ws.addEventListener('open', res));

let id = 0;
const pending = new Map();
const consoleErrors = [];
ws.addEventListener('message', (event) => {
  const msg = JSON.parse(event.data);
  if (msg.id && pending.has(msg.id)) {
    pending.get(msg.id)(msg);
    pending.delete(msg.id);
    return;
  }
  if (msg.method === 'Runtime.exceptionThrown') consoleErrors.push(`exception: ${msg.params.exceptionDetails.text}`);
  if (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'error') {
    consoleErrors.push(`console.error: ${msg.params.args.map((a) => a.value ?? a.description).join(' ')}`);
  }
  if (msg.method === 'Log.entryAdded' && msg.params.entry.level === 'error') consoleErrors.push(`log: ${msg.params.entry.text}`);
});

const send = (method, params = {}) => new Promise((resolve) => {
  const msgId = ++id;
  pending.set(msgId, resolve);
  ws.send(JSON.stringify({id: msgId, method, params}));
});
const evaluate = async (expression) => {
  const res = await send('Runtime.evaluate', {expression, awaitPromise: true, returnByValue: true});
  if (res.result?.exceptionDetails) return {error: res.result.exceptionDetails.text};
  return res.result?.result?.value;
};

await send('Runtime.enable');
await send('Log.enable');
await send('Page.enable');
await send('Emulation.setDeviceMetricsOverride', {width: 390, height: 844, deviceScaleFactor: 2, mobile: true});
await send('Page.navigate', {url: URL_APP});
await sleep(4000);

const report = {};
report.manifestHref = await evaluate(`document.querySelector('link[rel=manifest]')?.href`);
report.manifest = await evaluate(`fetch(document.querySelector('link[rel=manifest]').href).then(r=>r.json()).then(m=>({name:m.name,start_url:m.start_url,scope:m.scope,display:m.display,icons:m.icons.length,theme:m.theme_color}))`);
report.sw = await evaluate(`navigator.serviceWorker.getRegistration().then(r=>r&&({scope:r.scope,active:!!r.active,state:r.active&&r.active.state}))`);
report.caches = await evaluate(`caches.keys().then(async ks=>{const out={};for(const k of ks){out[k]=(await (await caches.open(k)).keys()).map(r=>new URL(r.url).pathname)}return out})`);
report.pill = await evaluate(`(()=>{const p=document.querySelector('.pwa-pill');return p?{text:p.textContent.trim(),rect:p.getBoundingClientRect().toJSON()}:null})()`);
report.displayMode = await evaluate(`matchMedia('(display-mode: standalone)').matches`);
report.bodyWidth = await evaluate(`({scroll:document.documentElement.scrollWidth,client:document.documentElement.clientWidth})`);

// 截图（首屏）
const shot = await send('Page.captureScreenshot', {format: 'png'});
await writeFile('/tmp/pwa-mobile.png', Buffer.from(shot.result.data, 'base64'));

// 离线：断网后重新加载，检查应用外壳仍然渲染
await send('Network.enable');
await send('Network.emulateNetworkConditions', {offline: true, latency: 0, downloadThroughput: 0, uploadThroughput: 0});
await send('Page.navigate', {url: URL_APP});
await sleep(3000);
report.offlineHeading = await evaluate(`document.querySelector('h1')?.innerText?.slice(0,30) || null`);
report.offlineBanner = await evaluate(`document.querySelector('.pwa-offline')?.textContent?.trim() || null`);
const shot2 = await send('Page.captureScreenshot', {format: 'png'});
await writeFile('/tmp/pwa-offline.png', Buffer.from(shot2.result.data, 'base64'));

report.consoleErrors = consoleErrors;
console.log(JSON.stringify(report, null, 2));
ws.close();
chrome.kill();
