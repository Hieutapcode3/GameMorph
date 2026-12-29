import fs from 'node:fs/promises';
import path from 'node:path';
import express from 'express';
import { ROOT, PROJECTS, PORT, GAME_PORT } from './config.js';
import { projects, loadProjects, createProject, plan, build, stop, subscribe, isBusy, updateMeta, chat, restore, historyFile, dropIdea, changeIdea, startBuild, mix, saveTune, measure, exportGame, drawArt, useArt, inUse } from './pipeline.js';
import { cleanMeta } from './meta.js';
import { TUNE_BRIDGE } from './tune.js';
import { readSkill, readSkillVersion, saveSkill } from './skill.js';
import { agents, act, cancel, sendCode } from './agents.js';
import { share, sharePublic, unshare } from './share.js';

await loadProjects();

/* ---- Cổng game: chỉ phát file, chạy cách ly, không gọi được mạng ---- */
const games = express();
games.disable('x-powered-by');
games.use((req, res, next) => {
  if (req.path.endsWith('project.json') || req.path.includes('/ref/')) return res.sendStatus(404);
  const self = `http://${req.headers.host}`;
  res.set({
    'Content-Security-Policy': `sandbox allow-scripts allow-pointer-lock; default-src 'none'; script-src ${self} 'unsafe-inline' blob:; style-src ${self} 'unsafe-inline'; img-src ${self} data: blob:; media-src data: blob:; font-src data:; worker-src blob:; frame-ancestors http://127.0.0.1:${PORT} http://localhost:${PORT}`,
    'Access-Control-Allow-Origin': '*', // game có origin rỗng, module Three.js cần header này
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
  });
  next();
});

/* ---- Cổng chính ---- */
const app = express();
app.disable('x-powered-by');
const hosts = (port) => new Set([`127.0.0.1:${port}`, `localhost:${port}`]);
/** Chặn trang web lạ mượn trình duyệt để gọi vào app (DNS rebinding và gọi chéo trang). */
const guard = (allowed) => (req, res, next) => {
  if (!allowed.has(req.headers.host)) return res.sendStatus(403);
  if (req.method !== 'GET' && !allowed.has(req.headers.origin?.replace('http://', ''))) return res.sendStatus(403);
  next();
};
games.use(guard(hosts(GAME_PORT)));
// Xem một mốc: vẫn ở đường dẫn của bản game để file trong lib/ nạp được
games.get('/:id/:v/:file', async (req, res, next) => {
  const ext = { 'index.html': 'html', 'shot-start.png': 'png' }[req.params.file];
  if (!ext || req.query.h === undefined) return next();
  const p = projects.get(req.params.id);
  const v = p?.versions.find((x) => x.id === req.params.v);
  const h = v?.history?.find((x) => String(x.n) === req.query.h);
  if (!h) return res.sendStatus(404);
  if (ext === 'html') return res.type('html').send(await fs.readFile(historyFile(p, v, `${h.n}.html`), 'utf8') + TUNE_BRIDGE);
  res.sendFile(historyFile(p, v, `${h.n}.${ext}`), { dotfiles: 'allow', cacheControl: false });
});
games.use(express.static(PROJECTS));
app.use(guard(hosts(PORT)));
app.use('/api/skill', express.json({ limit: '1mb' }));
app.use(express.json({ limit: '20kb' }));
app.use('/web', (_req, res) => res.redirect('/'));
app.use(express.static(path.join(ROOT, 'web')));

const find = (req, res, next) => {
  req.project = projects.get(req.params.id);
  if (!req.project) return res.status(404).json({ error: 'Không tìm thấy dự án' });
  next();
};

app.get('/api/projects', (_req, res) => res.json({ gamePort: GAME_PORT, projects: [...projects.values()].sort((a, b) => b.createdAt.localeCompare(a.createdAt)) }));
app.post('/api/projects', async (req, res) => {
  try { res.status(201).json(await createProject(req.body?.url, req.body?.brief)); } catch (e) { res.status(400).json({ error: e.message }); }
});
app.post('/api/projects/:id/retry', find, (req, res) => {
  const p = req.project;
  if (isBusy(p)) return res.status(409).json({ error: 'Dự án đang chạy' });
  if (!req.body?.version) {
    if (p.versions.length) return res.status(409).json({ error: 'Dự án đã có các bản, hãy làm lại từng bản' });
    void plan(p);
    return res.sendStatus(202);
  }
  const v = p.versions.find((x) => x.id === req.body.version);
  if (!v) return res.status(404).json({ error: 'Không tìm thấy bản này' });
  if (isBusy(v)) return res.status(409).json({ error: 'Bản này đang chạy' });
  void build(p, v);
  res.sendStatus(202);
});
const attempt = (fn) => async (req, res) => {
  try { await fn(req.project, req); res.sendStatus(204); } catch (e) { res.status(400).json({ error: e.message }); }
};
app.post('/api/projects/:id/meta', find, attempt((p, req) => { const change = cleanMeta(req.body, p); return updateMeta(p, () => change); }));
app.post('/api/projects/:id/play', find, attempt((p, req) => {
  const v = version(req);
  return updateMeta(p, (m) => ({ plays: { ...m.plays, [v.id]: (m.plays[v.id] || 0) + 1 } }));
}));
const version = (req, id = req.body?.version) => {
  const v = req.project.versions.find((x) => x.id === id);
  if (!v) throw new Error('Không tìm thấy bản này');
  return v;
};
app.post('/api/projects/:id/stop', find, attempt((p, req) => stop(p, req.body?.version && version(req), req.body?.art === true)));
app.post('/api/projects/:id/chat', find, attempt((p, req) => { void chat(p, version(req), req.body.text, req.body.tune === true); }));
app.post('/api/projects/:id/restore', find, attempt((p, req) => restore(p, version(req), req.body.n)));
app.post('/api/projects/:id/tune', find, attempt((p, req) => saveTune(p, version(req), req.body.values)));
app.post('/api/projects/:id/measure', find, attempt((p, req) => measure(p, version(req))));
app.get('/api/projects/:id/export/:v', find, async (req, res) => {
  try {
    const v = version(req, req.params.v);
    res.attachment(`${v.title}.html`).send(await exportGame(req.project, v));
  } catch (e) { res.status(400).type('text').send(e.message); }
});
app.post('/api/projects/:id/art', find, attempt((p, req) => drawArt(p, version(req), req.body.kind, req.body.text)));
app.post('/api/projects/:id/art/use', find, attempt((p, req) => { void useArt(p, version(req), req.body.file); }));
app.post('/api/projects/:id/idea', find, attempt((p, req) => { void changeIdea(p, version(req), req.body.text); }));
app.post('/api/projects/:id/drop', find, attempt((p, req) => dropIdea(p, version(req), req.body.dropped)));
app.post('/api/projects/:id/start', find, attempt((p) => startBuild(p)));
app.post('/api/projects/:id/mix', find, async (req, res) => {
  try { res.status(201).json(await mix(req.project, version(req, req.body?.play), version(req, req.body?.look), req.body.note)); } catch (e) { res.status(400).json({ error: e.message }); }
});
app.post('/api/projects/:id/share', find, async (req, res) => {
  try {
    const v = version(req);
    if (!v.current) throw new Error('Bản này chưa làm xong');
    res.status(201).json(await (req.body.public === true ? sharePublic : share)(req.project, v, exportGame));
  } catch (e) { res.status(400).json({ error: e.message, code: e.code }); }
});
app.post('/api/unshare', (_req, res) => { unshare(); res.sendStatus(204); });
const skill = (fn) => async (req, res) => { try { res.json(await fn(req)); } catch (e) { res.status(400).json({ error: e.message }); } };
app.get('/api/skill', skill(readSkill));
app.get('/api/skill/:n', skill(async (req) => ({ text: await readSkillVersion(Number(req.params.n)) })));
app.post('/api/skill', skill((req) => saveSkill(req.body)));
app.get('/api/agents', skill((req) => agents(req.query.fresh === '1')));
app.post('/api/agents/:id/:action', (req, res) => {
  const { id, action } = req.params;
  try {
    if (action === 'cancel') cancel(id);
    else if (action === 'code') sendCode(id, req.body?.code);
    else {
      if (action !== 'install' && inUse(id)) throw new Error(`${id === 'codex' ? 'Codex đang vẽ hình' : 'Claude đang làm game'}, chờ xong hoặc bấm dừng rồi mới đổi tài khoản`);
      void act(id, action);
    }
    res.sendStatus(202);
  } catch (e) { res.status(400).json({ error: e.message }); }
});
app.get('/api/events', (req, res) => {
  res.set({ 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache' });
  res.write(': ok\n\n');
  const off = subscribe((p) => res.write(`data: ${JSON.stringify(p)}\n\n`));
  const beat = setInterval(() => res.write(': ping\n\n'), 15_000);
  req.on('close', () => { off(); clearInterval(beat); });
});

const orExit = (port) => (e) => { if (e) { console.error(`Không mở được cổng ${port}, có thể app đang chạy ở cửa sổ khác: ${e.message}`); process.exit(1); } };
games.listen(GAME_PORT, '127.0.0.1', orExit(GAME_PORT));
app.listen(PORT, '127.0.0.1', (e) => {
  orExit(PORT)(e);
  console.log(`GameMorph đang chạy: http://localhost:${PORT}`);
});
