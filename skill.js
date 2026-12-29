import fs from 'node:fs/promises';
import path from 'node:path';
import { SKILL_DIR } from './config.js';

export const SKILL_MAX = 200_000;
const file = path.join(SKILL_DIR, 'SKILL.md');
const old = (n) => path.join(SKILL_DIR, 'history', `${n}.md`);
const index = path.join(SKILL_DIR, 'history', 'index.json');

let last = Promise.resolve();
/** Từng việc một, để hai lần lưu gần nhau không ghi đè nhau. */
const oneByOne = (fn) => { const run = last.then(fn); last = run.catch(() => {}); return run; };

async function write(target, data) {
  await fs.writeFile(`${target}.tmp`, data);
  await fs.rename(`${target}.tmp`, target);
}
async function add(versions, text, note) {
  const v = { n: (versions.at(-1)?.n || 0) + 1, at: new Date().toISOString(), note };
  await fs.mkdir(path.dirname(index), { recursive: true });
  await write(old(v.n), text);
  await write(index, JSON.stringify([...versions, v], null, 1));
  return [...versions, v];
}
/** SKILL.md là bản đang dùng. Sửa thẳng file bằng trình soạn thảo khác thì lần đọc sau tự thành bản mới. */
async function load() {
  const text = await fs.readFile(file, 'utf8');
  let versions = [];
  try { versions = JSON.parse(await fs.readFile(index, 'utf8')); } catch (e) { if (e.code !== 'ENOENT') throw e; }
  const known = versions.length ? await fs.readFile(old(versions.at(-1).n), 'utf8') : null;
  if (known !== text) versions = await add(versions, text, versions.length ? 'Sửa trực tiếp trong file SKILL.md' : 'Bản đầu tiên');
  return { text, versions, n: versions.at(-1).n };
}

export const readSkill = () => oneByOne(load);
export const readSkillVersion = async (n) => {
  if (!(await readSkill()).versions.some((v) => v.n === n)) throw new Error('Không tìm thấy bản skill này');
  return fs.readFile(old(n), 'utf8');
};
/** base là bản người dùng mở lúc bắt đầu sửa: khác bản hiện tại thì từ chối, để không đè mất bản mới hơn. */
export const saveSkill = ({ text, note = '', base } = {}) => oneByOne(async () => {
  if (typeof text !== 'string' || !text.trim() || text.length > SKILL_MAX) throw new Error(`Skill cần có nội dung, tối đa ${SKILL_MAX} ký tự`);
  if (typeof note !== 'string' || note.length > 200) throw new Error('Ghi chú tối đa 200 ký tự');
  const now = await load();
  if (base !== now.n) throw new Error(`Skill đã có bản ${now.n} mới hơn. Chép phần đang sửa ra ngoài, bấm Bỏ thay đổi rồi sửa trên bản mới`);
  const clean = text.replace(/\r\n/g, '\n');
  if (clean === now.text) throw new Error('Nội dung không có gì thay đổi');
  await add(now.versions, clean, note.trim());
  await write(file, clean);
  return load();
});
/** Phần đưa cho Claude: bỏ khối name, description ở đầu file. */
export const skillBody = (text) => text.replace(/^\uFEFF?---\r?\n[\s\S]*?\r?\n---\r?\n/, '').trim();
