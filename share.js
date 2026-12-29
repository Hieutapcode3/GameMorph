import { spawn } from 'node:child_process';
import crypto from 'node:crypto';
import dgram from 'node:dgram';
import express from 'express';
import { PORT } from './config.js';

const PUBLIC_MINUTES = 30;
/** Hai cửa riêng: trong Wi-Fi mở cho mạng nhà, ngoài Internet chỉ nghe trên máy này và đi qua đường hầm Cloudflare. */
const lan = { port: PORT + 2, host: '0.0.0.0', links: new Map() };
const wan = { port: PORT + 3, host: '127.0.0.1', links: new Map() };

/** Địa chỉ của máy trong mạng nhà, lấy theo card mạng đang ra Internet. Không gửi gói tin nào. */
const lanAddress = () => new Promise((resolve, reject) => {
  const s = dgram.createSocket('udp4');
  const fail = () => { s.close(); reject(new Error('Máy đang không nối mạng nên điện thoại chưa vào được')); };
  s.once('error', fail);
  s.connect(53, '8.8.8.8', () => { s.off('error', fail); const { address } = s.address(); s.close(); resolve(address); });
});

/** Chỉ phát đúng các bản đã bấm chia sẻ, mỗi bản là một file gói sẵn. Không có API nào ở đây. */
function open(door, pageOf) {
  const app = express();
  app.disable('x-powered-by');
  app.get('/:code', async (req, res) => {
    const hit = door.links.get(req.params.code);
    if (!hit) return res.sendStatus(404);
    res.set({
      'Content-Security-Policy': "sandbox allow-scripts allow-pointer-lock; frame-ancestors 'none'",
      'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer', 'X-Robots-Tag': 'noindex',
    });
    try { res.type('html').send(await pageOf(hit.p, hit.v)); } catch (e) { res.status(500).type('text').send(e.message); }
  });
  return new Promise((resolve, reject) => {
    const s = app.listen(door.port, door.host, (e) => (e ? reject(new Error(`Không mở được cổng ${door.port}: ${e.message}`)) : resolve(s)));
  });
}
async function add(door, p, v, pageOf) {
  door.server ??= open(door, pageOf); // giữ lời hứa, để hai lần bấm gần nhau không mở cổng hai lần
  try { await door.server; } catch (e) { door.server = undefined; throw e; }
  let code = [...door.links].find(([, x]) => x.p === p && x.v === v)?.[0];
  if (!code) door.links.set(code = crypto.randomBytes(9).toString('base64url'), { p, v });
  return code;
}
function close(door) {
  for (const x of door.links.values()) clearTimeout(x.timer);
  door.links.clear();
  door.server?.then((s) => { s.close(); s.closeAllConnections(); }, () => {});
  door.server = undefined;
}

/** Link cho máy cùng Wi-Fi, dùng tới khi tắt app. */
export async function share(p, v, pageOf) {
  const ip = await lanAddress();
  return { url: `http://${ip}:${lan.port}/${await add(lan, p, v, pageOf)}` };
}

const CLOUDFLARED = process.env.GM_CLOUDFLARED ? [process.env.GM_CLOUDFLARED]
  : ['cloudflared', ...(process.platform === 'win32' ? [`${process.env.ProgramFiles}\\cloudflared\\cloudflared.exe`, `${process.env['ProgramFiles(x86)']}\\cloudflared\\cloudflared.exe`, `${process.env.LOCALAPPDATA}\\Microsoft\\WinGet\\Links\\cloudflared.exe`] : [])];
let tunnel; // { child, url } khi đã nối

/** Đường hầm tạm của Cloudflare, không cần tài khoản. Trả { child, url } khi link đã vào được. */
function dig(cmd) {
  return new Promise((resolve, reject) => {
    const child = spawn(cmd, ['tunnel', '--no-autoupdate', '--url', `http://127.0.0.1:${wan.port}`], { stdio: ['ignore', 'ignore', 'pipe'], windowsHide: true });
    let log = '';
    const fail = (e) => { clearTimeout(timer); child.kill(); reject(e); };
    const timer = setTimeout(() => fail(new Error('Cloudflare chưa trả link sau 40 giây. Kiểm tra mạng rồi bấm lại')), 40_000);
    child.once('error', fail);
    child.once('exit', () => { if (tunnel?.child === child) closePublic(); fail(new Error(`Không mở được link công khai: ${log.trim().split('\n').at(-1)?.slice(0, 200)}`)); });
    child.stderr.on('data', (d) => {
      log = (log + d).slice(-20_000);
      const url = /https:\/\/[a-z0-9-]+\.trycloudflare\.com/.exec(log)?.[0];
      if (url && /Registered tunnel connection/.test(log)) { clearTimeout(timer); resolve({ child, url }); }
    });
  });
}
async function connect() {
  for (const cmd of CLOUDFLARED) try { return await dig(cmd); } catch (e) { if (e.code !== 'ENOENT') throw e; }
  throw Object.assign(new Error('Máy chưa có cloudflared, chương trình miễn phí của Cloudflare để mở link công khai'), { code: 'NO_CLOUDFLARED' });
}
let connecting;
/** Link cho người ở xa, tự tắt sau 30 phút. Trả { url, until }. */
export async function sharePublic(p, v, pageOf) {
  const code = await add(wan, p, v, pageOf);
  try { tunnel ??= await (connecting ??= connect().finally(() => { connecting = undefined; })); } catch (e) { closePublic(); throw e; }
  const link = wan.links.get(code);
  if (!link) throw new Error('Link vừa bị tắt');
  if (!link.until) {
    link.until = Date.now() + PUBLIC_MINUTES * 60_000;
    link.timer = setTimeout(() => { wan.links.delete(code); if (!wan.links.size) closePublic(); }, PUBLIC_MINUTES * 60_000);
  }
  return { url: `${tunnel.url}/${code}`, until: link.until };
}
export function closePublic() {
  const t = tunnel;
  tunnel = undefined;
  t?.child.kill();
  close(wan);
}
process.on('exit', closePublic);
for (const s of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(s, () => process.exit());
export function unshare() { close(lan); closePublic(); }
