import fs from 'node:fs/promises';
import path from 'node:path';

/** File xuất ra cũng bị cấm gọi mạng, y như khi chạy trong app. */
const CSP = `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline' data: blob:; style-src 'unsafe-inline'; img-src data: blob:; media-src data: blob:; font-src data:; worker-src blob:">`;
const MATTER = /<script\b[^>]*\bsrc=["'](?:\.\/)?lib\/matter\.min\.js["'][^>]*>\s*<\/script>/i;
const THREE = /(["'])(?:\.\/)?lib\/three\.module\.js\1/g;
const IMPORTMAP = /(<script\b[^>]*\btype=["']importmap["'][^>]*>)([\s\S]*?)<\/script>/i;
const ART = /(["'`(])(?:\.\/)?(art\/[\w-]+\.webp)/g;
const uri = (type, data) => `data:${type};base64,${Buffer.from(data).toString('base64')}`;

/** Gói game cùng thư viện và hình thành một file HTML chạy không cần mạng. dir là thư mục có lib/ và art/. */
export async function oneFile(html, dir) {
  const read = (f, enc) => fs.readFile(path.join(dir, f), enc);
  if (MATTER.test(html)) {
    const code = (await read('lib/matter.min.js', 'utf8')).replace(/<\/script/gi, '<\\/script');
    html = html.replace(MATTER, () => `<script>${code}</script>`);
  }
  let head = CSP;
  if (html.search(THREE) >= 0) {
    // three.core.js được nạp 2 lần trong three.module.js, nên đặt tên chung trong importmap để chỉ gói một bản
    const core = uri('text/javascript', await read('lib/three.core.js'));
    const three = uri('text/javascript', (await read('lib/three.module.js', 'utf8')).replaceAll('./three.core.js', 'gm-three-core'));
    html = html.replace(THREE, () => `"${three}"`);
    const map = html.match(IMPORTMAP);
    if (map) html = html.replace(map[2], () => map[2].replace(/"imports"\s*:\s*{/, (x) => `${x}"gm-three-core":"${core}",`));
    else head += `<script type="importmap">{"imports":{"gm-three-core":"${core}"}}</script>`;
  }
  for (const f of new Set([...html.matchAll(ART)].map((m) => m[2]))) {
    const data = uri('image/webp', await read(f));
    html = html.replace(ART, (all, q, name) => (name === f ? q + data : all));
  }
  const left = /["'`(](?:\.\/)?(?:lib|art)\/[\w.-]+/.exec(html);
  if (left) throw new Error(`Game còn dùng file rời ${left[0].slice(1)} nên chưa gói được`);
  const at = /<head\b[^>]*>/i.exec(html);
  return at ? html.slice(0, at.index + at[0].length) + head + html.slice(at.index + at[0].length) : head + html;
}
