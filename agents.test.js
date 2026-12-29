import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

// Codex giả: tài khoản là một file trong thư mục tạm, không đụng phiên đăng nhập thật
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gm-agents-'));
const me = path.join(dir, 'me');
fs.writeFileSync(me, 'a@b.c');
fs.writeFileSync(path.join(dir, 'fake.mjs'), `
import fs from 'node:fs';
const me = ${JSON.stringify(me)}, cmd = process.argv[2];
if (cmd === '--version') console.log('codex-cli 9.8.7');
if (cmd === 'logout') fs.rmSync(me);
if (cmd === 'login') { console.error('Mở link:\\nhttps://auth.openai.com/oauth/authorize?x=1\\n'); setInterval(() => { if (fs.existsSync(me + '.ok')) { fs.writeFileSync(me, 'new@b.c'); process.exit(); } }, 50); }
if (cmd === 'app-server') { process.stdin.resume(); console.log(JSON.stringify({ id: 1, result: {} })); console.log(JSON.stringify({ id: 2, result: { account: fs.existsSync(me) ? { type: 'chatgpt', email: fs.readFileSync(me, 'utf8'), planType: 'plus' } : null } })); }
`);
const win = process.platform === 'win32', bin = path.join(dir, win ? 'codex.cmd' : 'codex');
fs.writeFileSync(bin, win ? `@"${process.execPath}" "%~dp0fake.mjs" %*\r\n` : `#!/bin/sh\nexec "${process.execPath}" "${dir}/fake.mjs" "$@"\n`, { mode: 0o755 });
process.env.GM_CODEX = bin;
process.env.CLAUDE_CONFIG_DIR = path.join(dir, 'claude');
const { agents, act, cancel, sendCode, claudeAccount, loginUrl } = await import('./agents.js');
const until = async (ok) => { for (let i = 0; i < 100; i++) { const { codex } = await agents(); if (ok(codex)) return codex; await new Promise((r) => setTimeout(r, 100)); } assert.fail('chờ quá lâu'); };

test('đọc tài khoản, đăng xuất, đăng nhập, hủy', async () => {
  const first = await agents(true);
  assert.deepEqual(first.codex, { version: '9.8.7', account: { name: 'a@b.c', plan: 'plus', org: '' }, job: '', url: '', error: '' });

  await act('codex', 'logout');
  assert.equal((await agents()).codex.account, null);

  const half = act('codex', 'login');
  assert.equal((await until((c) => c.url)).url, 'https://auth.openai.com/oauth/authorize?x=1');
  assert.throws(() => act('codex', 'logout'), /việc khác/);
  cancel('codex');
  await half;
  assert.deepEqual([(await agents()).codex.account, (await agents()).codex.error], [null, '']);

  const full = act('codex', 'login');
  fs.writeFileSync(me + '.ok', '');
  await full;
  assert.equal((await agents()).codex.account.name, 'new@b.c');
});

test('chặn thao tác lạ, đọc kết quả của Claude', () => {
  for (const [id, a] of [['x', 'login'], ['toString', 'login'], ['claude', 'version'], ['claude', 'constructor']]) assert.throws(() => act(id, a));
  assert.throws(() => sendCode('claude', 'abcdefgh'), /kết thúc/);
  assert.equal(claudeAccount('{"loggedIn":false}'), null);
  assert.equal(claudeAccount('cảnh báo\n{"loggedIn":true,"email":"a@b.c","subscriptionType":"max"}').plan, 'max');
  assert.equal(loginUrl('visit: https://claude.ai/oauth/authorize?a=1&b'), '');
});
