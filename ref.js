import dns from 'node:dns';
import net from 'node:net';
import http from 'node:http';
import https from 'node:https';
import fs from 'node:fs/promises';
import path from 'node:path';

const blocked = new net.BlockList();
for (const [a, n] of [['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16],
  ['172.16.0.0', 12], ['192.0.0.0', 24], ['192.168.0.0', 16], ['198.18.0.0', 15], ['224.0.0.0', 3]]) blocked.addSubnet(a, n, 'ipv4');
for (const [a, n] of [['::', 127], ['64:ff9b::', 96], ['fc00::', 7], ['fe80::', 10], ['ff00::', 8]]) blocked.addSubnet(a, n, 'ipv6');

export function isPrivate(raw) {
  const ip = raw.toLowerCase();
  const v4 = ip.startsWith('::ffff:') ? ip.slice(7) : ip;
  if (net.isIPv4(v4)) return blocked.check(v4, 'ipv4');
  return !net.isIPv6(ip) || ip.startsWith('::ffff:') || blocked.check(ip, 'ipv6');
}

/** Kiểm tra IP ngay lúc nối, nên tên miền đổi IP giữa chừng cũng không lọt vào mạng nội bộ. */
function safeLookup(host, opts, cb) {
  dns.lookup(host, { ...opts, all: true }, (err, list) => {
    if (err) return cb(err);
    if (list.some((a) => isPrivate(a.address))) return cb(new Error('Link trỏ vào mạng nội bộ nên bị chặn'));
    return opts.all ? cb(null, list) : cb(null, list[0].address, list[0].family);
  });
}

export function parseUrl(raw) {
  let u;
  try { u = new URL(String(raw).trim()); } catch { throw new Error('Link không hợp lệ'); }
  if (!/^https?:$/.test(u.protocol)) throw new Error('Chỉ nhận link http hoặc https');
  const host = u.hostname.replace(/^\[|\]$/g, '');
  if (net.isIP(host) && isPrivate(host)) throw new Error('Link trỏ vào mạng nội bộ nên bị chặn');
  return u;
}

function get(raw, limit, hops = 5) {
  return new Promise((resolve, reject) => {
    const u = parseUrl(raw);
    const req = (u.protocol === 'https:' ? https : http).get(u, {
      lookup: safeLookup,
      headers: { 'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) GameMorph', 'accept-language': 'vi,en;q=0.8' },
    }, (res) => {
      if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
        res.resume();
        if (!hops) return reject(new Error('Link chuyển hướng quá nhiều lần'));
        return get(new URL(res.headers.location, u).href, limit, hops - 1).then(resolve, reject);
      }
      if (res.statusCode !== 200) { res.resume(); return reject(new Error(`Trang trả về mã ${res.statusCode}`)); }
      const chunks = [];
      let size = 0;
      res.on('data', (c) => {
        size += c.length;
        if (size > limit) req.destroy(new Error('Trang quá lớn'));
        else chunks.push(c);
      });
      res.on('end', () => resolve({ body: Buffer.concat(chunks), type: res.headers['content-type'] || '', url: u.href }));
    });
    req.setTimeout(20_000, () => req.destroy(new Error('Trang không phản hồi sau 20 giây')));
    req.on('error', reject);
  });
}

const decode = (s) => s.replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n)).replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
  .replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&');
const attr = (tag, name) => decode(new RegExp(`\\s${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`, 'i').exec(tag)?.slice(1).find((x) => x != null) || '');

export function extract(html, base) {
  const metas = {};
  for (const [t] of html.matchAll(/<meta\b[^>]*>/gi)) metas[(attr(t, 'property') || attr(t, 'name')).toLowerCase()] ||= attr(t, 'content');
  const title = metas['og:title'] || decode(/<title[^>]*>([\s\S]*?)<\/title>/i.exec(html)?.[1] || '').trim();
  const text = decode(html.replace(/<(script|style|noscript|svg)\b[\s\S]*?<\/\1>/gi, ' ').replace(/<\/(p|div|li|h\d|br)>|<br\s*\/?>/gi, '\n').replace(/<[^>]+>/g, ' '))
    .replace(/[ \t]+/g, ' ').replace(/\s*\n\s*/g, '\n').trim().slice(0, 9000);
  const shots = [], rest = [];
  for (const [t] of html.matchAll(/<(?:img|source)\b[^>]*>/gi)) {
    let src = (attr(t, 'srcset') || attr(t, 'data-src') || attr(t, 'src')).trim().split(/\s+/)[0];
    if (!src || src.startsWith('data:')) continue;
    try { src = new URL(src, base).href; } catch { continue; }
    if (/play-lh\.googleusercontent\.com/.test(src)) src = src.replace(/=w\d+-h\d+.*$/, '=w1080-h1920');
    (/screenshot|ảnh chụp/i.test(t) ? shots : rest).push(src);
  }
  const images = [...new Set([...shots, metas['og:image'], ...(shots.length ? [] : rest)].filter(Boolean))].slice(0, 6);
  return { title: title.replace(/\s+[-–|]\s+(Ứng dụng trên Google Play|Apps on Google Play|App Store|YouTube).*$/i, ''), description: metas['og:description'] || metas.description || '', text, images };
}

/** Nhận loại ảnh theo byte đầu, không tin content-type của trang. */
const imageExt = (b) => b[0] === 0x89 && b[1] === 0x50 ? 'png' : b[0] === 0xff && b[1] === 0xd8 ? 'jpg'
  : b.subarray(0, 3).toString() === 'GIF' ? 'gif' : b.subarray(8, 12).toString() === 'WEBP' ? 'webp' : null;

/** Đọc trang ref vào dir: page.txt và shot-N. Đã có page.txt thì dùng lại. */
export async function readRef(url, dir) {
  await fs.mkdir(dir, { recursive: true });
  const file = path.join(dir, 'page.txt');
  if (!(await fs.stat(file).catch(() => null))) {
    const page = await get(url, 8e6);
    const info = extract(page.body.toString('utf8'), page.url);
    await Promise.all(info.images.map(async (src, i) => {
      const img = await get(src, 6e6).catch(() => null);
      const ext = img && imageExt(img.body);
      if (ext) await fs.writeFile(path.join(dir, `shot-${i + 1}.${ext}`), img.body);
    }));
    await fs.writeFile(file, `${info.title}\n${info.description}\n\n${info.text}`);
  }
  const text = await fs.readFile(file, 'utf8');
  const images = (await fs.readdir(dir)).filter((f) => f.startsWith('shot-')).sort();
  return { title: text.split('\n')[0].trim() || new URL(url).hostname, text, images };
}
