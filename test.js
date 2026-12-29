import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { denyReason } from './ai.js';
import { isPrivate, parseUrl, extract } from './ref.js';
import { filterProjects } from './web/filter.js';
import { cleanMeta } from './meta.js';
import { readTune, writeTune } from './tune.js';
import { cleanBrief } from './web/brief.js';
import { oneFile } from './export.js';
import { worstSecond } from './playtest.js';
import { publicProject } from './publish.js';
import { planPrompt, ideaPrompt, buildPrompt, dimOf } from './prompts.js';

test('Claude chỉ đụng được file trong thư mục game', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'gm-'));
  const dir = path.join(root, 'v1');
  fs.mkdirSync(dir);
  fs.mkdirSync(path.join(root, 'v10'));
  assert.equal(denyReason(dir, 'Write', { file_path: path.join(dir, 'index.html') }), null);
  assert.equal(denyReason(dir, 'Read', { file_path: 'shot-start.png' }), null);
  for (const [tool, input] of [
    ['Bash', { command: 'dir' }], ['WebFetch', {}], ['mcp__x__y', {}],
    ['Read', { file_path: '../project.json' }], ['Write', { file_path: path.join(root, 'v10', 'a') }],
    ['Read', { file_path: '~/.claude/.credentials.json' }], ['Glob', { pattern: '../**' }], ['Grep', { path: os.homedir() }],
  ]) assert.ok(denyReason(dir, tool, input), `${tool} ${JSON.stringify(input)}`);
  if (process.platform !== 'win32') {
    fs.symlinkSync(root, path.join(dir, 'out'));
    assert.ok(denyReason(dir, 'Write', { file_path: path.join(dir, 'out', 'moi.txt') }));
  }
});

test('chặn link vào mạng nội bộ', () => {
  for (const ip of ['127.0.0.1', '10.1.2.3', '192.168.1.1', '169.254.169.254', '::1', '::ffff:127.0.0.1', '::ffff:7f00:1', 'fd00::1']) assert.ok(isPrivate(ip), ip);
  for (const ip of ['8.8.8.8', '2404:6800:4005::1']) assert.ok(!isPrivate(ip), ip);
  for (const u of ['http://127.0.0.1/', 'http://2130706433/', 'http://[::1]/', 'file:///etc/passwd', 'abc']) assert.throws(() => parseUrl(u), undefined, u);
  assert.equal(parseUrl(' https://play.google.com/x ').hostname, 'play.google.com');
});

test('rút tiêu đề, chữ và ảnh chụp từ trang Google Play', () => {
  const r = extract(`<title>x</title><meta property="og:title" content="Bóng &amp; Lửa - Ứng dụng trên Google Play"><script>bo()</script><p>Mô tả</p>
    <img src="https://play-lh.googleusercontent.com/icon=s64"><img alt="Ảnh chụp màn hình" src="https://play-lh.googleusercontent.com/abc=w526-h296-rw">`, 'https://play.google.com/');
  assert.equal(r.title, 'Bóng & Lửa');
  assert.ok(r.text.includes('Mô tả') && !r.text.includes('bo()'));
  assert.deepEqual(r.images, ['https://play-lh.googleusercontent.com/abc=w1080-h1920']);
});

test('lọc, tìm không dấu và sắp xếp dự án', () => {
  const p = (id, meta, createdAt, versions = []) => ({ id, title: id, createdAt, versions, meta });
  const all = [
    p('Bóng Lăn', { stage: 'testing', genre: 'Arcade', tags: ['bóng'], plays: { v1: 9 } }, '2026-01-01'),
    p('Đá Quý', { genre: 'Giải đố', favorite: true }, '2026-03-01', [{ title: 'Kính', material: 'Thủy tinh' }]),
    p('Cũ', { stage: 'archived' }, '2026-02-01'), p('Trống', undefined, '2025-01-01'),
  ];
  const ids = (f) => filterProjects(all, f).map((x) => x.id);
  assert.deepEqual(ids(), ['Đá Quý', 'Bóng Lăn', 'Trống']);
  assert.deepEqual(ids({ q: 'thuy TINH da' }), ['Đá Quý']);
  assert.deepEqual(ids({ stage: 'archived' }), ['Cũ']);
  assert.deepEqual(ids({ stage: 'idea', favorite: true }), ['Đá Quý']);
  assert.deepEqual(ids({ tag: 'bóng', genre: 'Arcade' }), ['Bóng Lăn']);
  assert.equal(ids({ sort: 'plays' })[0], 'Bóng Lăn');
});

test('chỉ nhận thay đổi hợp lệ', () => {
  const p = { versions: [{ id: 'v1' }] };
  assert.deepEqual(cleanMeta({ stage: 'testing', favorite: true, picked: 'v1' }, p), { stage: 'testing', favorite: true, picked: 'v1' });
  for (const bad of [{ stage: 'constructor' }, { picked: 'v9' }, { status: 'ready' }, { feedback: [] }, { favorites: 1 }]) assert.throws(() => cleanMeta(bad, p), undefined, JSON.stringify(bad));
});

test('mong muốn khi tạo dự án được kiểm tra và đi vào lời nhắc', () => {
  const b = cleanBrief({ dim: ['3D'], art: ['Low poly', 'Low poly'], mood: [], note: ' có mèo ' });
  assert.deepEqual(b, { dim: ['3D'], art: ['Low poly'], note: 'có mèo' });
  assert.deepEqual(cleanBrief(), {});
  for (const bad of [{ dim: ['2D', '3D'] }, { art: ['x'] }, { art: 'Neon' }, { note: 5 }, { note: 'a'.repeat(1001) }]) assert.throws(() => cleanBrief(bad), undefined, JSON.stringify(bad).slice(0, 60));
  for (const s of ['3D', 'Low poly', 'có mèo']) assert.ok(planPrompt([], b).includes(s), s);
  assert.ok(!planPrompt([], undefined).includes('Người tạo dự án muốn'));
  assert.equal(dimOf(b, { dim: '2D' }), '3D');
  assert.equal(dimOf({ dim: ['Có cả 2D và 3D'] }, { dim: '2D' }), '2D');
  const d = { palette: [], levels: [], dim: '3D' };
  assert.match(buildPrompt({ rules: [] }, d, b), /Three\.js[^]*/);
  assert.ok(buildPrompt({ rules: [] }, d, b).includes('có mèo'));
});

test('bản reskin giữ luật và điều khiển của game gốc, bản khác thì không', () => {
  const dna = { key: 'K', rules: [], control: 'DK-GOC', camera: 'CAM', pace: 'NHIP', unsure: [] };
  const d = { palette: [], levels: [] }, brief = { change: ['Khác hẳn'] };
  assert.ok(planPrompt([], brief).includes('Hướng đầu tiên là bản reskin'));
  for (const make of [(x) => buildPrompt(dna, x, brief), (x) => ideaPrompt(dna, brief, x, [], '')]) {
    assert.ok(make({ ...d, reskin: true }).includes('DK-GOC'));
    assert.ok(!make(d).includes('DK-GOC'));
  }
  assert.ok(!buildPrompt(dna, { ...d, reskin: true }, brief).includes('Khác hẳn'));
  assert.ok(buildPrompt(dna, d, brief).includes('Khác hẳn'));
});

test('bảng chỉnh nhanh: đọc, ghi giá trị trong khoảng, từ chối giá trị lạ', () => {
  const html = '<script type="application/json" id="tune">[{"id":"speed","label":"Tốc độ </b>","min":1,"max":9,"step":1,"value":4},{"id":"sky","label":"Nền","color":true,"value":"#112233"}]</script><script>var a="$&"</script>';
  const { html: out, changed } = writeTune(html, { speed: 7, sky: '#112233' });
  assert.deepEqual(readTune(out).map((t) => t.value), [7, '#112233']);
  assert.deepEqual(changed.map((t) => t.id), ['speed']);
  assert.ok(out.endsWith('<script>var a="$&"</script>'));
  for (const bad of [{ speed: 10 }, { speed: '7' }, { sky: '#</script>' }, { x: 1 }, { constructor: 1 }]) assert.throws(() => writeTune(html, bad), undefined, JSON.stringify(bad));
  assert.equal(readTune('<script>1</script>'), null);
  assert.throws(() => readTune('<script id="tune">[{"id":"a","label":"A","min":5,"max":1,"step":1,"value":2}]</script>'));
});

test('gói game thành một file: đủ thư viện, đủ hình, cấm mạng, báo khi còn file rời', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gm-'));
  for (const d of ['lib', 'art']) fs.mkdirSync(path.join(dir, d));
  fs.writeFileSync(path.join(dir, 'lib/matter.min.js'), 'var M="$&</script>"');
  fs.writeFileSync(path.join(dir, 'lib/three.core.js'), 'export const a=1');
  fs.writeFileSync(path.join(dir, 'lib/three.module.js'), "import {a} from './three.core.js';export {a} from './three.core.js'");
  fs.writeFileSync(path.join(dir, 'art/x-1.webp'), 'hinh');
  const page = (map) => `<!doctype html><head><meta charset="utf-8"></head><script src="lib/matter.min.js"></script>${map}<script type="module">i.src='art/x-1.webp';j.src="./art/x-1.webp"</script>`;
  const out = await oneFile(page('<script type="importmap">{"imports":{"three":"./lib/three.module.js"}}</script>'), dir);
  assert.ok(out.startsWith('<!doctype html><head><meta http-equiv="Content-Security-Policy"') && out.includes('var M="$&<\\/script>"'));
  const { imports } = JSON.parse(/importmap">(.*?)<\/script>/.exec(out)[1]);
  assert.equal(Buffer.from(imports.three.split(',')[1], 'base64').toString(), "import {a} from 'gm-three-core';export {a} from 'gm-three-core'");
  assert.ok(imports['gm-three-core'].startsWith('data:text/javascript;base64,'));
  assert.equal(out.split('data:image/webp;base64,aGluaA==').length, 3);
  assert.match(await oneFile(page('').replace('i.src', "import('./lib/three.module.js');i.src"), dir), /importmap">{"imports":{"gm-three-core"/);
  await assert.rejects(oneFile('<script src="lib/khac.js"></script>', dir), /lib\/khac\.js/);
});

test('trang công khai chỉ có bản chơi được, không có chat, ghi chú hay lượt chơi', () => {
  const v = { id: 'v1', title: 'A', status: 'editing', current: 2, note: 'MAT', chat: [{ text: 'MAT' }], history: [{ label: 'MAT' }], chatSession: 'MAT', mix: { note: 'MAT' }, art: { text: 'MAT' } };
  const p = { id: 'p1', title: 'P', url: 'https://x.vn/', createdAt: '2026-01-01', note: 'MAT', brief: { note: 'MAT' }, dna: { key: 'K', unsure: ['MAT'] }, meta: { plays: { MAT: 1 } }, versions: [v, { ...v, id: 'v2', status: 'error' }, { id: 'v3', status: 'ready' }] };
  const out = publicProject(p);
  assert.ok(!JSON.stringify(out).includes('MAT'));
  assert.deepEqual(out.versions, [{ id: 'v1', title: 'A', status: 'ready' }]);
  assert.equal(out.dna.key, 'K');
});

test('độ mượt lấy theo giây tệ nhất', () => {
  const smooth = Array(120).fill(1000 / 60);
  assert.equal(worstSecond(smooth), 60);
  assert.ok(worstSecond([...smooth, 500, ...smooth]) <= 32);
  assert.equal(worstSecond([]), 0);
});
