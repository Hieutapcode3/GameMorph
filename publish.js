import fs from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { ROOT, PROJECTS } from './config.js';
import { exportGame, historyFile } from './pipeline.js';
import { meta } from './web/filter.js';

const pick = (o, keys) => Object.fromEntries(keys.filter((k) => o[k] !== undefined).map((k) => [k, o[k]]));
const playable = (v) => v.current && ['ready', 'editing'].includes(v.status);

/** Trang này công khai: chỉ lấy các mục liệt kê ở đây, nên chat, ghi chú, lịch sử và lượt chơi không lọt ra. */
export const publicProject = (p) => ({
  ...pick(p, ['id', 'url', 'title', 'createdAt']), status: 'ready', note: '', dna: pick(p.dna || {}, ['key']),
  meta: pick(meta(p), ['stage', 'genre', 'tags', 'picked']),
  versions: p.versions.filter(playable).map((v) => ({ ...pick(v, ['id', 'title', 'reskin', 'dim', 'short', 'pitch', 'material', 'visual', 'palette', 'control', 'howTo', 'twist', 'levels', 'sound']), status: 'ready' })),
});

/** Chép mọi bản chơi được từ projects/ sang web/. Đọc xong hết mới ghi, để một game lỗi không làm hỏng web/. */
async function publish() {
  const web = path.join(ROOT, 'web');
  const list = path.join(web, 'projects.json');
  const out = [], files = [];
  for (const id of await fs.readdir(PROJECTS)) {
    let p;
    try { p = JSON.parse(await fs.readFile(path.join(PROJECTS, id, 'project.json'), 'utf8')); } catch (e) { if (e.code === 'ENOENT') continue; throw new Error(`${id}: ${e.message}`); }
    const shown = publicProject(p);
    if (!shown.versions.length) continue;
    out.push(shown);
    for (const v of p.versions.filter(playable)) {
      try { files.push([path.join(web, p.id, v.id), await exportGame(p, v), await fs.readFile(historyFile(p, v, `${v.current}.png`))]); } catch (e) { throw new Error(`${p.title}, ${v.title}: ${e.message}`); }
    }
  }
  if (!out.length) throw new Error('Chưa có game nào làm xong');
  // Chỉ xóa thư mục game của lần trước, theo đúng danh sách cũ
  for (const { id } of JSON.parse(await fs.readFile(list, 'utf8'))) if (/^[\w-]+$/.test(id) && id !== 'lib') await fs.rm(path.join(web, id), { recursive: true, force: true });
  for (const [dir, html, png] of files) {
    await fs.mkdir(dir, { recursive: true });
    await fs.writeFile(path.join(dir, 'index.html'), html);
    await fs.writeFile(path.join(dir, 'shot-start.png'), png);
  }
  await fs.writeFile(list, JSON.stringify(out, null, 1));
  for (const p of out) console.log(`${p.title}: ${p.versions.map((v) => v.title).join(', ')}`);
  console.log(`\nXong ${files.length} bản. Kéo thư mục này lên Cloudflare: ${web}`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await publish().catch((e) => { console.error(`Chưa cập nhật được web: ${e.message}`); process.exitCode = 1; });
