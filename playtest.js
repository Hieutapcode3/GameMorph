import path from 'node:path';
import fs from 'node:fs/promises';
import { chromium } from 'playwright-core';
import { readTune } from './tune.js';

/** Edge có sẵn trên Windows, nên không phải tải thêm trình duyệt. */
export async function launch() {
  const tries = process.env.GM_BROWSER ? [{ executablePath: process.env.GM_BROWSER }] : [{ channel: 'msedge' }, { channel: 'chrome' }, {}];
  let last;
  for (const t of tries) {
    try { return await chromium.launch({ ...t, args: ['--mute-audio'] }); } catch (e) { last = e; }
  }
  throw new Error(`Không mở được trình duyệt để chơi thử (cần Edge hoặc Chrome): ${last.message.split('\n')[0]}`);
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const state = (page) => page.evaluate(() => window.GM.state());

/** Chạm thật bằng một ngón, như trên điện thoại. */
async function play(page, touch, steps) {
  let at = null;
  const send = (type, p) => touch.send('Input.dispatchTouchEvent', { type, touchPoints: p ? [{ x: p.x, y: p.y }] : [] });
  const drag = async (to) => {
    const from = at;
    for (let k = 1; k <= 8; k++) await send('touchMove', { x: from.x + (to.x - from.x) * k / 8, y: from.y + (to.y - from.y) * k / 8 });
    at = to;
  };
  for (const s of steps) {
    if (s.do === 'down') { at = s; await send('touchStart', s); }
    else if (s.do === 'move') { if (at) await drag(s); }
    else if (s.do === 'up') { if (at && s.x != null && (s.x !== at.x || s.y !== at.y)) await drag(s); await send('touchEnd'); at = null; }
    else if (s.do !== 'wait') throw new Error(`Bước lạ trong GM.solution: ${JSON.stringify(s)}`);
    await sleep(Math.min(s.ms ?? 30, 8000));
  }
}

/** Chạy trong trang game: ghi lại khoảng cách giữa các khung hình, tính bằng mili giây. */
const WATCH = `{ const g = window.__gmPerf = { on: false, list: [] }; let last = 0; const f = (t) => { if (g.on && last) g.list.push(t - last); last = g.on ? t : 0; requestAnimationFrame(f); }; requestAnimationFrame(f); }`;
/** Số khung hình của một giây tệ nhất, vì trung bình cả màn sẽ giấu mất lúc giật. */
export function worstSecond(list) {
  let worst = Infinity, from = 0, sum = 0;
  list.forEach((ms, i) => {
    sum += ms;
    while (sum - list[from] >= 1000) sum -= list[from++];
    if (sum >= 1000) worst = Math.min(worst, (i - from + 1) * 1000 / sum);
  });
  return Math.round(worst === Infinity ? (sum ? list.length * 1000 / sum : 0) : worst);
}
/** Trình duyệt không có card đồ họa thì số đo thấp hơn máy thật. */
const isSoft = (page) => page.evaluate(() => {
  const gl = document.createElement('canvas').getContext('webgl'), x = gl?.getExtension('WEBGL_debug_renderer_info');
  return !gl || /swiftshader|llvmpipe|basic render|software/i.test(gl.getParameter(x ? x.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
});

/** Chơi thật bằng thao tác chạm trên màn cỡ điện thoại. Ảnh chụp ghi vào dir.
 * Trả { problems, perf }: problems rỗng là đạt; perf là khung hình/giây lúc nặng nhất trên máy này (fps)
 * và khi CPU chậm đi 4 lần như điện thoại tầm trung (phone), ở màn nặng nhất (level). */
export async function playtest(url, dir, needTune = false) {
  const browser = await launch();
  const problems = [];
  let perf;
  const cut = setTimeout(() => browser.close(), 240_000);
  try {
    const context = await browser.newContext({ viewport: { width: 390, height: 760 }, isMobile: true, hasTouch: true });
    const page = await context.newPage();
    const touch = await context.newCDPSession(page);
    const seen = new Set();
    const add = (t) => { if (!seen.has(t) && seen.size < 12) { seen.add(t); problems.push(t); } };
    page.on('pageerror', (e) => add(`Lỗi JavaScript: ${e.stack?.split('\n').slice(0, 3).join(' ') || e.message}`));
    page.on('console', (m) => m.type() === 'error' && !/favicon/.test(m.text() + m.location().url) && add(`Lỗi console: ${m.text()}`));
    await page.goto(url);
    await sleep(1500);
    const levels = await page.evaluate(() => typeof window.GM?.state === 'function' && typeof GM.load === 'function' && typeof GM.solution === 'function' && GM.levels);
    if (!levels) { add('Thiếu window.GM đúng quy ước (levels, state, load, solution).'); return { problems }; }
    if (levels < 5) add(`Mới có ${levels} màn, cần ít nhất 5.`);

    if (needTune) try {
      const tune = readTune(await fs.readFile(path.join(dir, 'index.html'), 'utf8'));
      if (!tune) add('Thiếu khối <script type="application/json" id="tune"> theo quy ước bảng chỉnh nhanh.');
      else for (const t of tune) for (const x of t.color ? ['#ff0000', t.value] : [t.min, t.max, t.value]) {
        const bad = await page.evaluate(([id, v]) => { try { window.GM.tune(id, v); } catch (e) { return String(e); } }, [t.id, x]);
        if (bad) { add(`GM.tune("${t.id}", ${x}) bị lỗi: ${bad}`); break; }
        await sleep(120);
      }
    } catch (e) { add(`Bảng chỉnh nhanh sai quy ước: ${e.message}`); }

    await page.evaluate(WATCH);
    const measure = (on) => page.evaluate((x) => { const g = window.__gmPerf, l = g.list; g.on = x; if (x) g.list = []; return l; }, on);
    let heavy = { fps: Infinity };
    for (let i = 0; i < levels; i++) {
      await page.evaluate((n) => window.GM.load(n), i);
      await sleep(1500);
      const idle = await state(page);
      if (idle.phase !== 'play') { add(`Màn ${i + 1}: chưa chơi gì mà phase đã là "${idle.phase}".`); continue; }
      if (i === 0) await page.screenshot({ path: path.join(dir, 'shot-start.png') });
      if (i === levels - 1) await page.screenshot({ path: path.join(dir, 'shot-last.png') });
      const steps = await page.evaluate((n) => window.GM.solution(n), i);
      await measure(true);
      await play(page, touch, steps);
      if (i === 0) { await page.evaluate(() => { window.__gmPerf.on = false; }); await page.screenshot({ path: path.join(dir, 'shot-action.png') }); await page.evaluate(() => { window.__gmPerf.on = true; }); }
      let s, t = 0;
      do { s = await state(page); if (s.phase === 'win') break; await sleep(250); } while ((t += 250) < 12_000);
      const fps = worstSecond(await measure(false));
      if (fps <= heavy.fps) heavy = { fps, level: i };
      if (s.phase !== 'win') add(`Màn ${i + 1}: chơi theo GM.solution(${i}) mà không thắng, state cuối là ${JSON.stringify(s)}.`);
    }

    if (heavy.fps) {
      await touch.send('Emulation.setCPUThrottlingRate', { rate: 4 });
      await page.evaluate((n) => window.GM.load(n), heavy.level);
      await sleep(1500);
      const steps = await page.evaluate((n) => window.GM.solution(n), heavy.level);
      await measure(true);
      await play(page, touch, steps);
      for (let t = 0; t < 8000 && (await state(page)).phase === 'play'; t += 250) await sleep(250);
      perf = { fps: heavy.fps, phone: worstSecond(await measure(false)), level: heavy.level + 1, soft: await isSoft(page) };
      await touch.send('Emulation.setCPUThrottlingRate', { rate: 1 });
    }

    await page.setViewportSize({ width: 1280, height: 720 });
    await page.reload();
    await sleep(1500);
    await page.screenshot({ path: path.join(dir, 'shot-wide.png') });
    if ((await fs.stat(path.join(dir, 'shot-start.png')).catch(() => ({ size: 0 }))).size < 8000) add('Màn hình gần như trống.');
  } catch (e) {
    problems.push(`Chơi thử bị dừng: ${e.message.split('\n')[0]}`);
  } finally {
    clearTimeout(cut);
    await browser.close().catch(() => {});
  }
  return { problems, perf };
}
