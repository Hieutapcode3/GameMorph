import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

test('skill: lưu thành bản mới, không đè bản mới hơn, nhận sửa thẳng trong file', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gm-skill-'));
  fs.writeFileSync(path.join(dir, 'SKILL.md'), '---\nname: a\n---\n\nMột');
  process.env.GM_SKILL = dir;
  const s = await import('./skill.js');
  assert.equal((await s.readSkill()).n, 1);
  assert.equal(s.skillBody((await s.readSkill()).text), 'Một');
  assert.equal(s.skillBody('Hai\n---\nBa\n---\n'), 'Hai\n---\nBa\n---');
  const two = await Promise.allSettled([s.saveSkill({ text: 'A', base: 1 }), s.saveSkill({ text: 'B', base: 1 })]);
  assert.deepEqual(two.map((x) => x.status), ['fulfilled', 'rejected']);
  for (const bad of [{ text: ' ', base: 2 }, { text: 'A', base: 2 }, { text: 5, base: 2 }, {}]) await assert.rejects(s.saveSkill(bad));
  fs.writeFileSync(path.join(dir, 'SKILL.md'), 'C');
  assert.deepEqual((await s.readSkill()).versions.map((v) => v.n), [1, 2, 3]);
  assert.equal(await s.readSkillVersion(2), 'A');
  await assert.rejects(s.readSkillVersion(9));
});
