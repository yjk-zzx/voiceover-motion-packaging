// Deterministic frame renderer for a voiceover-packaging film.
// 用法（在 agent-motion 项目根目录执行）：
//   node work/<slug>/render.mjs sample                 只渲关键帧做样段评审
//   node work/<slug>/render.mjs full                   全片渲染（默认 60fps）
//   node work/<slug>/render.mjs full 0 19.2            只重渲某个时间窗口
//   node work/<slug>/render.mjs full 0 84.54 60        全片 + 指定 fps
//
// 本文件路径无关：放在 work/<任意名称>/ 下即可，输出目录、访问 URL、时长都自动推断。
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { startServer } from '../../serve.mjs';
import { launchBrowser } from '../../scripts/browser.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));   // .../work/<slug>
const SLUG = path.basename(HERE);

const mode = process.argv[2] || 'sample';
const isFull = mode === 'full';
const outDir = path.join(HERE, isFull ? 'frames' : 'samples');
await mkdir(outDir, { recursive: true });

const { server, url } = await startServer({ port: 0 });
const browser = await launchBrowser();
const page = await browser.newPage({ viewport: { width: 1080, height: 1920 }, deviceScaleFactor: 1 });
const errors = [];
page.on('pageerror', e => errors.push(e.message));
page.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text()); });

// serve.mjs 以项目根为静态根，所以 URL 用 /work/<slug>/index.html
await page.goto(`${url}/work/${SLUG}/index.html`);
await page.waitForFunction(() => window.__filmReady === true, null, { timeout: 60000 });

// 视频 seek 落定后再截图，否则会截到上一帧画面
await page.evaluate(() => {
  const vids = [...document.querySelectorAll('video:not([loop])')];
  window.__seekTo = async (t) => {
    // 量化到源片 30fps 栅格：60fps 输出时相邻两帧共用同一源帧，一半的 seek 立即返回
    const st = Math.round(t * 30) / 30;
    await Promise.all(vids.map(v => new Promise(res => {
      if (Math.abs(v.currentTime - st) < 0.02 && v.readyState >= 2) return res();
      const done = () => { v.removeEventListener('seeked', done); res(); };
      v.addEventListener('seeked', done, { once: true });
      v.currentTime = st;
      setTimeout(res, 1200); // 安全兜底
    })));
  };
});

// 时长从 film 实例读，避免在脚本里重复硬编码
const DUR = await page.evaluate(() => window.film.duration);

// 输出帧率：argv[5] 优先，默认 60fps。
// 源片通常 30fps，视频画面部分是帧重复；流畅度提升来自包装动画按 60fps 重采样。
const OUT_FPS = process.argv[5] !== undefined ? parseFloat(process.argv[5]) : 60;

const times = isFull
  ? Array.from({ length: Math.round(DUR * OUT_FPS) }, (_, i) => i / OUT_FPS)
  : [1.0, 2.2, 3.5, 5.0, 8.0, 12.0,
     14.5, 20.5, 24.0, 27.5,
     30.5, 33.0, 36.0, 40.0, 43.5, 46.5,
     50.5, 55.8, 58.5, 60.5,
     63.0, 69.0, 72.5,
     77.0, 81.0, 83.5];

// 可选时间窗口，用于改完某段后只重渲该段
const from = process.argv[3] !== undefined ? parseFloat(process.argv[3]) : 0;
const to = process.argv[4] !== undefined ? parseFloat(process.argv[4]) : Infinity;
const jobs = times.map((t, i) => ({ t, i })).filter(({ t }) => t >= from && t < to);

const started = Date.now();
for (let k = 0; k < jobs.length; k++) {
  const { t, i } = jobs[k];
  await page.evaluate(async (tt) => { await window.__seekTo(tt); window.film.renderAt(tt); }, t);
  const name = `frame-${String(i).padStart(4, '0')}.${isFull ? 'jpg' : 'png'}`;
  await page.screenshot({ path: path.join(outDir, name), type: isFull ? 'jpeg' : 'png', quality: isFull ? 92 : undefined });
  if (k % 10 === 0 || k === jobs.length - 1) {
    console.log(`${k + 1}/${jobs.length} frame=${i} t=${t.toFixed(2)}s elapsed=${((Date.now() - started) / 1000).toFixed(1)}s`);
  }
}
await writeFile(path.join(outDir, 'times.json'), JSON.stringify(times, null, 2) + '\n');
if (errors.length) console.log('PAGE ERRORS:', errors.slice(0, 10));
await browser.close();
server.close();
console.log('DONE', outDir, `fps=${OUT_FPS} dur=${DUR}`);
