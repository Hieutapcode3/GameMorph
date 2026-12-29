import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import { agentEnv } from './ai.js';
import { CODEX, env as codexEnv, killTree } from './art.js';

const win = process.platform === 'win32';
const LOGIN_MINUTES = 10, INSTALL_MINUTES = 15;

// CLI vừa cài nằm ở hai thư mục này, app đang mở chưa thấy trong PATH nên thêm sẵn
process.env.PATH = [process.env.PATH, path.join(os.homedir(), '.local', 'bin'), win && process.env.APPDATA && path.join(process.env.APPDATA, 'npm')].filter(Boolean).join(path.delimiter);

/** Bản Claude mà SDK chạy khi làm game. Tài khoản phải hỏi đúng bản này. */
function bundled() {
  try { return createRequire(import.meta.url).resolve(`@anthropic-ai/claude-agent-sdk-${process.platform}-${process.arch}/claude${win ? '.exe' : ''}`); } catch { throw new Error('Thiếu Claude đi kèm app. Xóa thư mục node_modules rồi chạy lại start.bat'); }
}

/** Chạy một lệnh cố định, trả { code, out }. Không có chữ của người dùng trong tham số nên qua shell được. */
function run(file, args, { env, shell = false, input, minutes = 0.5, started = () => {}, onText = () => {} }) {
  return new Promise((resolve) => {
    const child = spawn(file, args, { env, shell, windowsHide: true });
    let out = '';
    const add = (d) => { out = (out + d).slice(-50_000); onText(out, child); };
    child.stdout.on('data', add);
    child.stderr.on('data', add);
    child.stdin.on('error', () => {}); // lệnh thoát sớm thì xem ở mã thoát
    if (input) child.stdin.write(input);
    started(child);
    const timer = setTimeout(() => killTree(child), minutes * 60_000);
    const done = (code) => { clearTimeout(timer); resolve({ code, out }); };
    child.once('error', (e) => { out += e.message; done(-1); });
    child.once('close', done);
  });
}
const codex = (args, o) => run(CODEX, args, { env: codexEnv(), shell: win, ...o });
const claude = async (args, o) => run(bundled(), args, { env: agentEnv(), ...o });
const versionOf = ({ code, out }) => (code === 0 ? /\d+\.\d+\.\d+\S*/.exec(out)?.[0] || 'không rõ' : null);

export function claudeAccount(out) {
  const s = JSON.parse(out.slice(out.indexOf('{'), out.lastIndexOf('}') + 1));
  return s.loggedIn ? { name: s.email || s.authMethod, plan: s.subscriptionType || '', org: s.orgName || '' } : null;
}

/** Dòng trả lời account/read của codex app-server. undefined: chưa thấy trả lời. */
export function codexAccount(out) {
  for (const l of out.split('\n')) {
    let m;
    try { m = JSON.parse(l); } catch { continue; }
    if (m.id !== 2) continue;
    if (m.error) throw new Error(m.error.message);
    const a = m.result.account;
    return a && { name: a.email || (a.type === 'apiKey' ? 'API key, tính tiền theo lượt dùng' : a.type), plan: a.planType || '', org: '' };
  }
}

/** Link đăng nhập CLI in ra. Chờ có ký tự xuống dòng phía sau để không lấy link bị cắt đôi. */
export const loginUrl = (out) => /(https:\/\/\S*oauth\S*)\s/.exec(out)?.[1] || '';

const ASK_ACCOUNT = [
  { id: 1, method: 'initialize', params: { clientInfo: { name: 'gamemorph', version: '0.1.0' } } },
  { method: 'initialized' },
  { id: 2, method: 'account/read', params: { refreshToken: false } },
].map((x) => JSON.stringify(x) + '\n').join('');

const AGENTS = {
  claude: {
    install: () => (win
      ? run('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-Command', 'irm https://claude.ai/install.ps1 | iex'], { env: process.env, ...track('claude', INSTALL_MINUTES) })
      : run('curl -fsSL https://claude.ai/install.sh | bash', [], { env: process.env, shell: true, ...track('claude', INSTALL_MINUTES) })),
    login: () => claude(['auth', 'login', '--claudeai'], track('claude', LOGIN_MINUTES)),
    logout: () => claude(['auth', 'logout'], track('claude', 1)),
    version: () => run('claude', ['--version'], { env: agentEnv(), shell: win }),
    async account() { return claudeAccount((await claude(['auth', 'status'])).out); },
  },
  codex: {
    install: () => run('npm', ['install', '-g', '@openai/codex'], { env: process.env, shell: win, ...track('codex', INSTALL_MINUTES) }),
    login: () => codex(['login'], track('codex', LOGIN_MINUTES)),
    logout: () => codex(['logout'], track('codex', 1)),
    version: () => codex(['--version']),
    async account() {
      const { out } = await codex(['app-server'], { input: ASK_ACCOUNT, onText: (t, child) => { if (/"id":2\b/.test(t)) child.stdin.end(); } });
      const a = codexAccount(out);
      if (a === undefined) throw new Error('Codex không trả lời, có thể bản trên máy đã cũ');
      return a;
    },
  },
};

const jobs = {}, errors = {}, info = {};
const track = (id, minutes) => ({
  minutes,
  started: (child) => { jobs[id].child = child; },
  onText: (out) => { if (jobs[id].action === 'login') jobs[id].url = loginUrl(out); },
});

async function read(id) {
  const a = AGENTS[id], version = versionOf(await a.version());
  // Claude đi kèm app nên có tài khoản kể cả khi máy chưa cài CLI
  if (!version && id === 'codex') return { version, account: null };
  try { return { version, account: await a.account() }; } catch (e) { return { version, account: null, unknown: `Không đọc được tài khoản: ${e.message}` }; }
}

/** Tình trạng hai agent. fresh: hỏi lại CLI, bỏ kết quả đã nhớ. */
export async function agents(fresh) {
  return Object.fromEntries(await Promise.all(Object.keys(AGENTS).map(async (id) => {
    if (fresh && !jobs[id]) delete info[id];
    const i = await (info[id] ??= read(id));
    return [id, { ...i, job: jobs[id]?.action || '', url: jobs[id]?.url || '', error: errors[id] || '' }];
  })));
}

const FAILED = { install: 'Chưa cài được', login: 'Chưa đăng nhập được', logout: 'Chưa đăng xuất được' };

/** Bắt đầu cài, đăng nhập hoặc đăng xuất. Trả về lời hứa xong việc, trang web hỏi tiến độ qua agents(). */
export function act(id, action) {
  if (!Object.hasOwn(AGENTS, id) || !Object.hasOwn(FAILED, action)) throw new Error('Không có thao tác này');
  if (jobs[id]) throw new Error('Đang làm một việc khác, chờ xong đã');
  const job = jobs[id] = { action };
  delete errors[id];
  return (async () => {
    let r;
    try { r = await AGENTS[id][action](); } catch (e) { r = { code: -1, out: e.message }; }
    const now = await (info[id] = read(id));
    // Tin vào tình trạng đọc lại được, không chỉ mã thoát: bộ cài có thể báo xong mà chưa có lệnh
    const ok = action === 'install' ? now.version : r.code === 0 && (action === 'login' ? now.account : !now.account && !now.unknown);
    if (!ok && !job.cancelled) {
      const last = r.out.replace(/\x1b\[[\d;]*m|Paste code here if prompted > /g, '').trim().split('\n').filter((l) => l.trim() && !l.includes('https://')).at(-1)?.trim().slice(0, 200);
      errors[id] = `${FAILED[action]}: ${last || 'CLI không cho biết lý do'}`;
    }
    delete jobs[id];
  })();
}

export function cancel(id) {
  const job = jobs[id];
  if (!job?.child || job.action !== 'login') throw new Error('Không có lượt đăng nhập nào để hủy');
  job.cancelled = true;
  killTree(job.child);
}

/** Mã mà trang đăng nhập Claude đưa ra khi mở link ở trình duyệt khác. */
export function sendCode(id, code) {
  const job = jobs[id];
  if (id !== 'claude' || job?.action !== 'login' || !job.child) throw new Error('Lượt đăng nhập này đã kết thúc');
  if (typeof code !== 'string' || !/^[\w#.~-]{8,2000}$/.test(code.trim())) throw new Error('Mã không đúng, hãy chép lại cả dòng');
  job.child.stdin.write(code.trim() + '\n');
}
