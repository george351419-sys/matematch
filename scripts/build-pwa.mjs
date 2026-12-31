/**
 * PWA 构建收尾：为 dist/sw.js 注入版本号与预缓存清单。
 *
 * Vite 打包出的 JS/CSS 带内容哈希，Service Worker 无法在源码里写死文件名，
 * 因此构建后再扫描 dist，把应用外壳（HTML、JS、CSS、图标、manifest）列进
 * 预缓存，并用这些文件的内容哈希生成缓存版本号。内容一变，版本号就变，
 * 老缓存会在 activate 时被清掉。
 */
import {createHash} from 'node:crypto';
import {readdir, readFile, writeFile} from 'node:fs/promises';
import {join, relative, resolve, sep} from 'node:path';

const dist = resolve(process.cwd(), 'dist');

async function walk(dir) {
  const entries = await readdir(dir, {withFileTypes: true});
  const files = [];
  for (const entry of entries) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) files.push(...await walk(full));
    else files.push(full);
  }
  return files;
}

function fail(message) {
  console.error(`[pwa] ${message}`);
  process.exit(1);
}

const files = (await walk(dist)).map((file) => relative(dist, file).split(sep).join('/'));
const has = (name) => files.includes(name);

for (const required of ['index.html', 'manifest.webmanifest', 'sw.js', 'mark.svg']) {
  if (!has(required)) fail(`缺少 dist/${required}`);
}

const manifest = JSON.parse(await readFile(join(dist, 'manifest.webmanifest'), 'utf8'));
for (const icon of manifest.icons ?? []) {
  if (!has(icon.src)) fail(`manifest 引用的图标不存在：dist/${icon.src}`);
}

const shell = files
  .filter((file) => file === 'index.html'
    || file === 'manifest.webmanifest'
    || file === 'mark.svg'
    || /^assets\/.+\.(js|css)$/.test(file)
    || /^icons\/.+\.png$/.test(file))
  .sort();

const hash = createHash('sha256');
for (const file of shell) {
  hash.update(file);
  hash.update(await readFile(join(dist, file)));
}
const version = hash.digest('hex').slice(0, 10);

// 目录入口用它自己的地址入缓存，导航请求（/matematch/）才能命中
const precache = shell.map((file) => (file === 'index.html' ? './' : `./${file}`));
const swPath = join(dist, 'sw.js');
const sw = await readFile(swPath, 'utf8');
if (!sw.includes('__VERSION__') || !sw.includes('__PRECACHE__')) {
  fail('dist/sw.js 缺少占位符，可能已被注入过');
}
await writeFile(swPath, sw
  .replace('__VERSION__', version)
  .replace('__PRECACHE__', JSON.stringify(precache, null, 2)));

console.log(`[pwa] 缓存版本 ${version}，预缓存 ${precache.length} 个文件`);
for (const file of precache) console.log(`  · ${file}`);
