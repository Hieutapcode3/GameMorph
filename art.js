import { spawn } from 'node:child_process';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { launch } from './playtest.js';

export const CODEX = process.env.GM_CODEX || 'codex';
const COUNT = 2;
const MINUTES = 15;
const GENERATED = path.join(process.env.CODEX_HOME || path.join(os.homedir(), '.codex'), 'generated_images');

export const KINDS = { sprite: 'Nhân vật hoặc đồ vật', scene: 'Ảnh nền' };
const prompt = (kind, text, look) => `$imagegen Dùng công cụ tạo ảnh có sẵn để tạo đúng ${COUNT} ảnh khác nhau, rồi chép vào thư mục hiện tại với tên image-1.png và image-2.png. Không tạo file khác, không viết code, không hỏi lại.
Ảnh dùng trong game điện thoại. Cần vẽ: <<${text}>>
Phong cách chung của game: ${look}
${kind === 'scene' ? 'Khổ dọc 2:3, phủ kín khung hình, chừa phần giữa thoáng để đặt vật chơi, không có nhân vật.' : 'Khổ vuông, chỉ một hình duy nhất nằm trọn giữa khung, không cắt mép. Nền phải là một màu xanh lá #00FF00 phẳng tuyệt đối, không bóng đổ, không chuyển màu. Không dùng màu xanh đó trên hình.'}
Không có chữ, logo, khung viền. Không vẽ nhân vật có bản quyền.`;

/** Dùng gói đã đăng nhập trong Codex, nên bỏ key ra để không bị tính tiền vào key. */
export function env() {
  const e = { ...process.env, NO_COLOR: '1' };
  for (const k of ['OPENAI_API_KEY', 'CODEX_API_KEY', 'FORCE_COLOR']) delete e[k];
  return e;
}

/** Dừng cả lệnh con: trên Windows, tiến trình mình giữ chỉ là vỏ cmd. */
export function killTree(child) {
  if (process.platform === 'win32') spawn('taskkill', ['/pid', String(child.pid), '/t', '/f']); else child.kill();
}

/** Chạy Codex một lượt, chờ tới khi xong. Lời nhắc đi qua stdin nên không dính dấu nháy của Windows. */
function runCodex(cwd, text, signal) {
  return new Promise((resolve, reject) => {
    const win = process.platform === 'win32';
    // Trên Windows lệnh codex là file .cmd nên phải qua shell. Các tham số đều cố định, không có chữ của người dùng.
    const child = spawn(CODEX, ['exec', '--skip-git-repo-check', '-s', 'workspace-write', '--ephemeral', '-'], { cwd, env: env(), shell: win, windowsHide: true });
    let log = '';
    const add = (d) => { log = (log + d).slice(-20_000); };
    child.stdout.on('data', add);
    child.stderr.on('data', add);
    child.stdin.on('error', () => {}); // Codex thoát sớm thì lý do nằm ở log
    child.stdin.end(text);
    const kill = () => killTree(child);
    let late = false;
    const timer = setTimeout(() => { late = true; kill(); }, MINUTES * 60_000);
    signal.addEventListener('abort', kill, { once: true });
    const done = (fn) => { clearTimeout(timer); signal.removeEventListener('abort', kill); fn(); };
    child.once('error', (e) => done(() => reject(e.code === 'ENOENT' ? new Error(NO_CODEX) : e)));
    child.once('close', () => done(() => {
      if (signal.aborted) return reject(new Error('Đã dừng'));
      if (late) return reject(new Error(`Codex chạy quá ${MINUTES} phút nên đã dừng`));
      resolve(log);
    }));
  });
}
const NO_CODEX = 'Máy chưa có Codex. Mở mục Cấu hình agent ở thanh bên để cài và đăng nhập tài khoản ChatGPT';
function why(log) {
  if (/not recognized|command not found/i.test(log) && log.length < 600) return NO_CODEX;
  if (/not logged in|codex login|401 unauthorized/i.test(log)) return 'Codex chưa đăng nhập. Mở mục Cấu hình agent ở thanh bên để đăng nhập rồi thử lại';
  if (/usage limit|rate limit/i.test(log)) return 'Gói ChatGPT của bạn đã hết hạn mức Codex, thử lại sau';
  return `Codex không trả về ảnh nào: ${log.trim().split('\n').filter(Boolean).at(-1)?.slice(0, 200) || 'không có thông báo'}`;
}

/** Ảnh trong thư mục làm việc. Codex quên chép thì lấy ảnh mới nhất trong kho ảnh của nó. */
async function found(dir, since) {
  const list = async (root) => (await Promise.all((await fs.readdir(root, { recursive: true }).catch(() => []))
    .filter((f) => /\.(png|webp|jpe?g)$/i.test(f)).map(async (f) => ({ file: path.join(root, f), at: (await fs.stat(path.join(root, f))).mtimeMs })))).filter((x) => x.at >= since);
  let l = await list(dir);
  if (!l.length) l = await list(GENERATED);
  return l.sort((a, b) => b.at - a.at).slice(0, COUNT).map((x) => x.file).sort();
}

/** Tách nền xanh (hoặc nền trong sẵn), cắt sát hình, thu nhỏ và nén WebP. Chạy trong trình duyệt nên không cần thư viện ảnh. */
export async function cutOut(files, kind) {
  const browser = await launch();
  try {
    const page = await browser.newPage();
    return await Promise.all(files.map(async (f) => page.evaluate(async ([b64, sprite]) => {
      const img = await createImageBitmap(await (await fetch('data:image/png;base64,' + b64)).blob());
      let c = new OffscreenCanvas(img.width, img.height), g = c.getContext('2d', { willReadFrequently: true });
      g.drawImage(img, 0, 0);
      let box = { x: 0, y: 0, w: c.width, h: c.height }, limit = 1080;
      if (sprite) {
        limit = 512;
        const d = g.getImageData(0, 0, c.width, c.height), a = d.data, W = c.width, H = c.height;
        let x0 = W, y0 = H, x1 = -1, y1 = -1, solid = 0;
        for (let i = 0; i < a.length; i += 4) {
          const green = a[i + 1] - Math.max(a[i], a[i + 2]); // nền #00FF00 là 255, hình thường dưới 60
          if (green > 60) { a[i + 3] = Math.min(a[i + 3], Math.max(0, 255 - (green - 60) * 2.2)); a[i + 1] = Math.max(a[i], a[i + 2]); }
          if (a[i + 3] < 24) continue;
          const x = i / 4 % W, y = Math.floor(i / 4 / W);
          x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); solid++;
        }
        if (solid < W * H * 0.01 || solid > W * H * 0.93) return null; // hình trống, hoặc nền không tách được
        g.putImageData(d, 0, 0);
        box = { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
      }
      const k = Math.min(1, limit / Math.max(box.w, box.h)), w = Math.round(box.w * k), h = Math.round(box.h * k);
      const out = new OffscreenCanvas(w, h), o = out.getContext('2d');
      o.imageSmoothingQuality = 'high';
      o.drawImage(c, box.x, box.y, box.w, box.h, 0, 0, w, h);
      const bytes = new Uint8Array(await (await out.convertToBlob({ type: 'image/webp', quality: 0.88 })).arrayBuffer());
      let s = '';
      for (let i = 0; i < bytes.length; i += 8192) s += String.fromCharCode(...bytes.subarray(i, i + 8192));
      return { w, h, data: btoa(s) };
    }, [(await fs.readFile(f)).toString('base64'), kind === 'sprite'])));
  } finally { await browser.close(); }
}

/** Nhờ Codex vẽ, xử lý rồi ghi vào dir. Trả [{ file, w, h }] để người dùng chọn. */
export async function draw(dir, kind, text, look, signal) {
  const work = await fs.mkdtemp(path.join(os.tmpdir(), 'gm-art-'));
  try {
    const since = Date.now() - 1000;
    const log = await runCodex(work, prompt(kind, text, look), signal);
    const files = await found(work, since);
    if (!files.length) throw new Error(why(log));
    const cut = (await cutOut(files, kind)).filter(Boolean);
    if (!cut.length) throw new Error('Hình vẽ ra không tách được nền. Thử tả lại rồi vẽ lần nữa');
    await fs.mkdir(dir, { recursive: true });
    const id = Date.now().toString(36);
    return await Promise.all(cut.map(async ({ w, h, data }, i) => {
      const file = `${id}-${i + 1}.webp`;
      await fs.writeFile(path.join(dir, file), Buffer.from(data, 'base64'));
      return { file, w, h };
    }));
  } finally { await fs.rm(work, { recursive: true, force: true }); }
}
