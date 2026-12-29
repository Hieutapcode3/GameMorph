import fs from 'node:fs/promises';
import path from 'node:path';
import { createRequire } from 'node:module';
import { PROJECTS, GAME_PORT, PARALLEL, MAX_REPAIRS } from './config.js';
import { readRef, parseUrl } from './ref.js';
import { runClaude } from './ai.js';
import { playtest } from './playtest.js';
import * as P from './prompts.js';
import { meta } from './web/filter.js';
import { cleanBrief } from './web/brief.js';
import { readTune, writeTune } from './tune.js';
import { readSkill, skillBody } from './skill.js';
import { oneFile } from './export.js';
import { KINDS, draw } from './art.js';

export const CHAT_MAX = 4000;
const require = createRequire(import.meta.url);
const matterFile = path.join(path.dirname(require.resolve('matter-js/package.json')), 'build/matter.min.js');
const threeDir = path.dirname(require.resolve('three'));

export const projects = new Map();
const listeners = new Set();
export const subscribe = (fn) => { listeners.add(fn); return () => listeners.delete(fn); };

const dirOf = (p) => path.join(PROJECTS, p.id);
export const versionDir = (p, v) => path.join(dirOf(p), v.id);
/** Mỗi mốc là <n>.html và <n>.png, để ngoài thư mục game nên Claude không sửa được. */
export const historyFile = (p, v, name) => path.join(dirOf(p), 'history', v.id, name);

let writing = Promise.resolve();
/** Ghi file tạm rồi đổi tên, để tắt app giữa chừng không làm hỏng dữ liệu. */
function save(p) {
  for (const fn of listeners) fn(p);
  const data = JSON.stringify(p, null, 2);
  writing = writing.then(async () => {
    const file = path.join(dirOf(p), 'project.json');
    await fs.writeFile(`${file}.tmp`, data);
    await fs.rename(`${file}.tmp`, file);
  }).catch((e) => console.error('Không lưu được dự án', p.id, e.message));
  return writing;
}

/** Sửa giai đoạn, yêu thích, bản được chọn, lượt chơi của dự án rồi lưu. */
export function updateMeta(p, change) {
  p.meta = { ...meta(p), ...change(meta(p)) };
  return save(p);
}

const BUSY = ['queued', 'writing', 'testing', 'fixing', 'polishing', 'reading', 'planning', 'editing'];
export const isBusy = (x) => BUSY.includes(x.status);

export async function loadProjects() {
  await fs.mkdir(PROJECTS, { recursive: true });
  for (const id of await fs.readdir(PROJECTS)) {
    let p;
    try { p = JSON.parse(await fs.readFile(path.join(PROJECTS, id, 'project.json'), 'utf8')); } catch { continue; }
    projects.set(p.id, p);
    for (const v of p.versions) {
      if (v.art?.status === 'drawing') v.art = { ...v.art, status: 'error', note: 'App đã tắt khi đang vẽ. Bấm vẽ lại để chạy tiếp.' };
      try {
        if (v.status === 'editing') {
          await useFiles(p, v, v.current);
          Object.assign(v, { status: 'ready', note: '' });
          v.chat.push(line('claude', 'App đã tắt khi đang sửa nên game giữ nguyên. Bạn gửi lại yêu cầu nhé.'));
          await save(p);
        } else if (v.status === 'thinking') v.status = 'idea';
        else if (v.status === 'ready') {
          const same = v.current && await fs.readFile(path.join(versionDir(p, v), 'index.html'), 'utf8') === await fs.readFile(historyFile(p, v, `${v.current}.html`), 'utf8');
          if (!same) { await snapshot(p, v, v.current ? 'Cập nhật từ file trong thư mục' : 'Bản đầu tiên'); await save(p); }
        }
      } catch (e) { Object.assign(v, { status: 'error', note: `Không đọc được file game: ${e.message}` }); }
    }
    for (const x of [p, ...p.versions]) if (isBusy(x)) Object.assign(x, { status: 'error', note: 'App đã tắt khi đang làm dở. Bấm làm lại để chạy tiếp.' });
  }
}

const line = (from, text, n) => ({ from, text, at: new Date().toISOString(), ...(n && { n }) });

/* ---- Lịch sử từng bản ---- */
async function snapshot(p, v, label, { warn, skill, perf } = {}) {
  const n = (v.history?.at(-1)?.n || 0) + 1;
  await fs.mkdir(historyFile(p, v, ''), { recursive: true });
  await fs.copyFile(path.join(versionDir(p, v), 'shot-start.png'), historyFile(p, v, `${n}.png`));
  await fs.copyFile(path.join(versionDir(p, v), 'index.html'), historyFile(p, v, `${n}.html`));
  let tune = null;
  try { tune = readTune(await fs.readFile(historyFile(p, v, `${n}.html`), 'utf8')); } catch { /* khai báo sai thì coi như chưa có bảng chỉnh */ }
  v.history = [...(v.history || []), { n, label, at: new Date().toISOString(), ...(tune && { tune }), ...(warn && { warn }), ...(skill && { skill }), ...(perf && { perf }) }];
  v.current = n;
}
async function useFiles(p, v, n) {
  await fs.copyFile(historyFile(p, v, `${n}.html`), path.join(versionDir(p, v), 'index.html'));
  await fs.copyFile(historyFile(p, v, `${n}.png`), path.join(versionDir(p, v), 'shot-start.png'));
}
/** Mốc đang dùng, gói thành một file HTML. */
export async function exportGame(p, v) {
  if (!v.current) throw new Error('Bản này chưa làm xong');
  return oneFile(await fs.readFile(historyFile(p, v, `${v.current}.html`), 'utf8'), versionDir(p, v));
}
/** Quay về một mốc. Các mốc khác vẫn còn, lần sửa sau thêm mốc mới. */
export async function restore(p, v, n) {
  if (v.status !== 'ready') throw new Error('Bản này đang được làm, chờ xong rồi quay về');
  if (!v.history?.some((h) => h.n === n)) throw new Error('Không tìm thấy mốc này');
  await useFiles(p, v, n);
  v.current = n;
  return save(p);
}

let active = 0;
const waiting = [];
async function slot(signal, fn) {
  if (active >= PARALLEL) await new Promise((r) => waiting.push(r));
  else active++;
  try { signal.throwIfAborted(); return await fn(); } finally {
    if (waiting.length) waiting.shift()(); else active--;
  }
}

const aborts = new Map();
/** Dừng việc tạo của cả dự án, hoặc chỉ dừng lượt chat của một bản, hoặc chỉ dừng vẽ hình. */
export function stop(p, v, art) {
  const key = v ? `${p.id}/${v.id}${art ? '/art' : ''}` : p.id;
  aborts.get(key)?.abort(new Error('Đã dừng'));
  aborts.delete(key);
}
function signalOf(key) {
  if (!aborts.has(key)) aborts.set(key, new AbortController());
  return aborts.get(key).signal;
}

export async function createProject(rawUrl, wishes) {
  const brief = cleanBrief(wishes);
  const url = parseUrl(rawUrl).href;
  const p = { id: `p${Date.now().toString(36)}`, url, title: new URL(url).hostname, createdAt: new Date().toISOString(), status: 'reading', note: '', brief, dna: null, versions: [] };
  await fs.mkdir(dirOf(p), { recursive: true });
  projects.set(p.id, p);
  await save(p);
  void plan(p);
  return p;
}

const explain = (e, signal) => (signal.aborted ? 'Đã dừng.' : /not logged in|please run \/login/i.test(e.message) ? 'Claude chưa đăng nhập. Mở mục Cấu hình agent ở thanh bên để đăng nhập rồi thử lại.' : String(e.message || e).slice(0, 400));

export async function plan(p) {
  const signal = signalOf(p.id);
  try {
    Object.assign(p, { status: 'reading', note: 'Đang đọc trang game' });
    await save(p);
    const refDir = path.join(dirOf(p), 'ref');
    const ref = await readRef(p.url, refDir);
    Object.assign(p, { title: ref.title, status: 'planning', note: `Đọc được trang và ${ref.images.length} ảnh, đang lập 5 hướng` });
    await save(p);
    const r = await slot(signal, async () => runClaude({ dir: refDir, prompt: P.planPrompt(ref.images, p.brief), system: P.analystSystem(skillBody((await readSkill()).text)), schema: P.planSchema, readOnly: true, signal, maxTurns: 20 }));
    if (!r.data) throw new Error('Claude không trả về bản phân tích đúng mẫu');
    p.dna = r.data.dna;
    p.meta = { ...meta(p), genre: r.data.dna.genre, tags: r.data.dna.tags.slice(0, 5), ...p.meta };
    p.usage = r.usage;
    p.versions = r.data.directions.map((d, i) => ({ id: `v${i + 1}`, ...d, ...(i === 0 && { reskin: true }), dim: P.dimOf(p.brief, d), status: 'idea', note: 'Chờ bạn duyệt' }));
    Object.assign(p, { status: 'review', note: '5 ý tưởng đã sẵn sàng, chờ bạn duyệt' });
    await save(p);
  } catch (e) {
    Object.assign(p, { status: 'error', note: explain(e, signal) });
    await save(p);
  }
}

/** Agent đang làm dở việc nào không, để không đổi tài khoản giữa chừng. */
export const inUse = (id) => [...projects.values()].some((p) => (id === 'codex' ? p.versions.some((v) => v.art?.status === 'drawing') : [p, ...p.versions].some((x) => isBusy(x) || x.status === 'thinking')));

/* ---- Duyệt ý tưởng trước khi viết ---- */
const idea = (p, v) => {
  if (p.status !== 'review' || v.status !== 'idea') throw new Error('Ý tưởng này không còn ở bước duyệt');
};
export function dropIdea(p, v, dropped) {
  idea(p, v);
  v.dropped = dropped === true;
  return save(p);
}
export function changeIdea(p, v, raw) {
  idea(p, v);
  const text = message(raw ?? '', true);
  Object.assign(v, { status: 'thinking', note: 'Đang nghĩ ý tưởng khác', dropped: false });
  return think(p, v, text);
}
async function think(p, v, text) {
  const signal = signalOf(p.id);
  await save(p);
  try {
    const others = p.versions.filter((x) => x !== v && !x.dropped);
    const r = await slot(signal, async () => runClaude({ dir: path.join(dirOf(p), 'ref'), prompt: P.ideaPrompt(p.dna, p.brief, v, others, text), system: P.analystSystem(skillBody((await readSkill()).text)), schema: P.ideaSchema, readOnly: true, signal, maxTurns: 6 }));
    if (!r.data) throw new Error('Claude không trả về ý tưởng đúng mẫu');
    Object.assign(v, r.data, { dim: P.dimOf(p.brief, r.data), note: 'Chờ bạn duyệt' });
  } catch (e) { v.note = `Chưa đổi được: ${explain(e, signal)}`; }
  v.status = 'idea';
  await save(p);
}
export async function startBuild(p) {
  if (p.status !== 'review') throw new Error('Dự án không còn ở bước duyệt ý tưởng');
  if (p.versions.some((v) => v.status === 'thinking')) throw new Error('Còn ý tưởng đang đổi, chờ xong rồi bắt đầu');
  const keep = p.versions.filter((v) => !v.dropped);
  if (!keep.length) throw new Error('Cần giữ lại ít nhất một ý tưởng');
  p.versions = keep;
  for (const v of keep) { delete v.dropped; Object.assign(v, { status: 'queued', note: 'Đang chờ tới lượt' }); }
  Object.assign(p, { status: 'ready', note: '' });
  await save(p);
  for (const v of keep) void build(p, v);
}

/* ---- Lai hai bản ---- */
export async function mix(p, a, b, raw) {
  if (a === b) throw new Error('Hãy chọn hai bản khác nhau');
  if (![a, b].every((x) => x.current)) throw new Error('Chỉ lai được các bản đã làm xong');
  const note = message(raw ?? '', true);
  const v = {
    id: `v${Math.max(...p.versions.map((x) => +x.id.slice(1))) + 1}`, title: `${a.title} x ${b.title}`,
    pitch: `Cách chơi của ${a.title}, khoác hình ảnh và vật liệu của ${b.title}.`,
    dim: b.dim, material: b.material, visual: b.visual, palette: b.palette, sound: b.sound,
    control: a.control, short: a.short, howTo: a.howTo, twist: a.twist, levels: a.levels,
    mix: { play: a.id, look: b.id, note }, status: 'queued', note: 'Đang chờ tới lượt',
  };
  p.versions.push(v);
  await save(p);
  void build(p, v);
  return v;
}
/** Chép game gốc vào làm nền, và để game cho hình ảnh bên cạnh cho Claude đọc. */
async function prepareMix(p, v, dir) {
  const [a, b] = [v.mix.play, v.mix.look].map((id) => p.versions.find((x) => x.id === id));
  await fs.copyFile(historyFile(p, a, `${a.current}.html`), path.join(dir, 'index.html'));
  await fs.copyFile(historyFile(p, b, `${b.current}.html`), path.join(dir, 'mau-hinh.html'));
  await fs.copyFile(historyFile(p, b, `${b.current}.png`), path.join(dir, 'mau-hinh.png'));
  for (const x of [a, b]) await fs.cp(path.join(versionDir(p, x), 'art'), path.join(dir, 'art'), { recursive: true }).catch((e) => { if (e.code !== 'ENOENT') throw e; });
  return P.mixPrompt(a, b, v);
}

const toolNote = { Write: 'Đang viết code', Edit: 'Đang sửa code', Read: 'Đang xem lại', Grep: 'Đang xem lại', Glob: 'Đang xem lại' };

export async function build(p, v) {
  const signal = signalOf(p.id);
  const dir = versionDir(p, v);
  const set = (status, note) => { Object.assign(v, { status, note }); return save(p); };
  const usage = { input: 0, cached: 0, output: 0, usd: 0 };
  let sessionId, skill, perf;
  const ask = async (prompt) => {
    const r = await runClaude({ dir, prompt, system: P.makerSystem(skillBody(skill.text)), resume: sessionId, signal, onEvent: (tool) => {
      const note = toolNote[tool];
      if (note && note !== v.note) { v.note = note; for (const fn of listeners) fn(p); }
    } });
    sessionId = r.sessionId;
    for (const k of ['input', 'cached', 'output']) usage[k] += r.usage[k];
    usage.usd = r.usage.usd; // SDK đã cộng dồn chi phí qua các lượt resume
    Object.assign(v, { sessionId, usage });
  };
  const test = async (note) => {
    await set('testing', note);
    signal.throwIfAborted();
    const r = await playtest(gameUrl(p, v), dir, true);
    perf = r.perf;
    return r.problems;
  };

  await set('queued', 'Đang chờ tới lượt');
  try {
    await slot(signal, async () => {
      const started = Date.now();
      await fs.rm(dir, { recursive: true, force: true });
      await fs.mkdir(path.join(dir, 'lib'), { recursive: true });
      await fs.copyFile(matterFile, path.join(dir, 'lib/matter.min.js'));
      for (const f of ['three.module.js', 'three.core.js']) await fs.copyFile(path.join(threeDir, f), path.join(dir, 'lib', f));
      const file = path.join(dir, 'index.html');
      const good = path.join(dir, 'index.good.html');

      const repairUntilGood = async () => {
        let problems = await test('Đang chơi thử từng màn');
        for (let i = 1; problems.length && i <= MAX_REPAIRS; i++) {
          await set('fixing', `Có lỗi, đang sửa lần ${i}`);
          await ask(P.repairPrompt(problems));
          problems = await test('Đang chơi thử lại');
        }
        return problems;
      };

      skill = await readSkill(); // cả lượt viết dùng một bản, dù skill được sửa giữa chừng
      await set('writing', 'Đang viết code');
      await ask(v.mix ? await prepareMix(p, v, dir) : P.buildPrompt(p.dna, v, p.brief));
      let problems = await repairUntilGood();
      if (!problems.length) {
        await fs.copyFile(file, good);
        await set('polishing', 'Đang trau chuốt hình ảnh');
        await ask(P.polishPrompt(perf));
        if ((await repairUntilGood()).length) {
          await fs.copyFile(good, file);
          problems = await test('Bản trau chuốt bị lỗi, quay về bản chạy được');
        }
      }
      for (const f of [good, path.join(dir, 'mau-hinh.html'), path.join(dir, 'mau-hinh.png')]) await fs.rm(f, { force: true });
      v.seconds = Math.round((Date.now() - started) / 1000);
      v.problems = problems;
      if (!problems.length) await snapshot(p, v, 'Bản đầu tiên', { skill: skill.n, perf });
      await set(problems.length ? 'error' : 'ready', problems.length ? `Vẫn còn lỗi sau ${MAX_REPAIRS} lần sửa` : '');
    });
  } catch (e) {
    await set('error', explain(e, signal));
  }
}

/**
 * Một lượt chat với bản game. Claude sửa thẳng index.html, còn người dùng vẫn chơi mốc đang dùng.
 * Chơi thử đạt thì thành mốc mới, không đạt thì trả file về như cũ.
 */
export function chat(p, v, raw, addTune = false) {
  const text = addTune ? 'Thêm bảng chỉnh nhanh' : message(raw);
  return turn(p, v, text, addTune ? P.addTunePrompt : P.chatPrompt(text), addTune);
}
function turn(p, v, text, request, addTune) {
  editable(v);
  const before = v.chat || [];
  v.chat = [...before, line('user', text)];
  v.status = 'editing';
  return edit(p, v, text, request, before, addTune);
}
function message(raw, optional = false) {
  const text = typeof raw === 'string' ? raw.trim() : '';
  if ((!text && !optional) || text.length > CHAT_MAX) throw new Error(`Tin nhắn cần có chữ, tối đa ${CHAT_MAX} ký tự`);
  return text;
}
const gameUrl = (p, v) => `http://127.0.0.1:${GAME_PORT}/${p.id}/${v.id}/index.html`;
const editable = (v) => { if (v.status !== 'ready' || !v.current) throw new Error('Bản này đang được làm, chờ xong đã nhé'); };

/** Lưu các thanh trượt thành mốc mới, không gọi AI. Vẫn chơi thử, nhưng chỉ cảnh báo vì người dùng đã tự chọn số. */
export async function saveTune(p, v, values) {
  editable(v);
  const dir = versionDir(p, v);
  const file = path.join(dir, 'index.html');
  Object.assign(v, { status: 'editing', note: 'Đang chơi thử số mới' });
  try {
    const { html, changed } = writeTune(await fs.readFile(file, 'utf8'), values);
    if (!changed.length) throw new Error('Chưa có mục nào thay đổi');
    await save(p);
    await fs.writeFile(file, html);
    const { problems, perf } = await playtest(gameUrl(p, v), dir, true);
    await snapshot(p, v, `Chỉnh nhanh: ${changed.map((t) => `${t.label} ${t.value}`).join(', ')}`, { warn: problems[0], perf });
  } catch (e) {
    await useFiles(p, v, v.current);
    throw e;
  } finally {
    Object.assign(v, { status: 'ready', note: '' });
    await save(p);
  }
}

/** Đo độ mượt của mốc đang dùng, game giữ nguyên. */
export async function measure(p, v) {
  editable(v);
  Object.assign(v, { status: 'editing', note: 'Đang chơi thử để đo độ mượt' });
  try {
    await save(p);
    const { problems, perf } = await playtest(gameUrl(p, v), versionDir(p, v));
    if (!perf) throw new Error(problems[0] || 'Không đo được');
    v.history.find((h) => h.n === v.current).perf = perf;
  } finally {
    Object.assign(v, { status: 'ready', note: '' });
    await save(p);
  }
}

/* ---- Hình do AI vẽ: vẽ ra vài hình, người dùng chọn, Claude mới đưa vào game ---- */
export async function drawArt(p, v, kind, raw) {
  const text = message(raw);
  if (!Object.hasOwn(KINDS, kind)) throw new Error('Chọn loại hình cần vẽ');
  if (!v.current) throw new Error('Bản này chưa làm xong');
  if (v.art?.status === 'drawing') throw new Error('Đang vẽ hình cho bản này rồi');
  const key = `${p.id}/${v.id}/art`;
  const signal = signalOf(key);
  v.art = { status: 'drawing', kind, text, at: new Date().toISOString() };
  await save(p);
  try {
    const picks = await draw(path.join(versionDir(p, v), 'art'), kind, text, `${v.visual} Vật liệu: ${v.material} Bảng màu: ${v.palette.join(', ')}`, signal);
    v.art = { ...v.art, status: 'ready', picks };
  } catch (e) { v.art = { ...v.art, status: 'error', note: explain(e, signal) }; }
  aborts.delete(key);
  await save(p);
}
export function useArt(p, v, file) {
  const pick = v.art?.picks?.find((x) => x.file === file);
  if (!pick) throw new Error('Không tìm thấy hình này');
  return turn(p, v, `Dùng hình đã chọn: ${v.art.text}`, P.artPrompt(v.art, pick));
}

async function edit(p, v, text, request, before, addTune) {
  const key = `${p.id}/${v.id}`;
  const signal = signalOf(key);
  const dir = versionDir(p, v);
  const file = path.join(dir, 'index.html');
  const set = (note) => { v.note = note; return save(p); };
  const ask = async (prompt) => {
    const r = await runClaude({ dir, prompt, system: P.makerSystem(skillBody(skill.text)), resume: v.chatSession, signal, onEvent: (tool) => {
      const note = toolNote[tool];
      if (note && note !== v.note) { v.note = note; for (const fn of listeners) fn(p); }
    } });
    v.chatSession = r.sessionId;
    return r.text;
  };
  let reply, n, skill, perf;
  try {
    await set('Đang đọc yêu cầu');
    skill = await readSkill();
    const old = await fs.readFile(file, 'utf8');
    const needTune = addTune || v.history.some((h) => h.n === v.current && h.tune);
    const first = () => ask(P.chatStart(p.dna, v, p.brief, before.slice(-10)) + request);
    try { reply = await (v.chatSession ? ask(request) : first()); } catch (e) {
      // Cuộc chat cũ không còn trên máy (chép dự án sang máy khác, Claude Code dọn bớt): bắt đầu lại, kèm các tin gần nhất
      if (!v.chatSession || !/No conversation found/i.test(e.message)) throw e;
      delete v.chatSession;
      reply = await first();
    }
    if (await fs.readFile(file, 'utf8') !== old) {
      const test = async (note) => { await set(note); signal.throwIfAborted(); const r = await playtest(gameUrl(p, v), dir, needTune); perf = r.perf; return r.problems; };
      let problems = await test('Đang chơi thử từng màn');
      for (let i = 1; problems.length && i <= MAX_REPAIRS; i++) {
        await set(`Có lỗi, đang sửa lần ${i}`);
        await ask(P.repairPrompt(problems));
        problems = await test('Đang chơi thử lại');
      }
      signal.throwIfAborted();
      if (problems.length) throw new Error(`bản sửa bị lỗi khi chơi thử: ${problems[0]}`);
      await snapshot(p, v, text.slice(0, 200), { skill: skill.n, perf });
      n = v.current;
    }
  } catch (e) {
    reply = signal.aborted ? 'Đã dừng, game giữ nguyên.' : `Chưa sửa được nên game giữ nguyên. Lý do: ${explain(e, signal)}`;
    await useFiles(p, v, v.current).catch((x) => console.error('Không trả lại được file game', key, x.message));
  }
  if (aborts.get(key)?.signal === signal) aborts.delete(key);
  v.chat = [...v.chat, line('claude', reply || 'Xong.', n)];
  v.status = 'ready';
  await set('');
}
