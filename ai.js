import path from 'node:path';
import fs from 'node:fs';
import { query } from '@anthropic-ai/claude-agent-sdk';
import { MODEL } from './config.js';

const FILE_TOOLS = ['Read', 'Write', 'Edit', 'Glob', 'Grep'];

/** Có key thì Claude Code tính tiền vào key thay vì dùng gói đã đăng nhập, nên bỏ key ra. */
export function agentEnv() {
  const env = { ...process.env };
  delete env.ANTHROPIC_API_KEY;
  return env;
}

/** Đường dẫn thật, kể cả khi file chưa có: link trỏ ra ngoài thư mục cũng bị phát hiện. */
function realPath(p) {
  if (fs.existsSync(p)) return fs.realpathSync(p);
  const up = path.dirname(p);
  return up === p ? p : path.join(realPath(up), path.basename(p));
}

/** Lý do chặn, hoặc null nếu tool chỉ đụng file trong dir. */
export function denyReason(dir, tool, input = {}) {
  if (!FILE_TOOLS.includes(tool)) return `${tool} không được dùng ở đây.`;
  const root = realPath(path.resolve(dir));
  const targets = [input.file_path, input.path, tool === 'Glob' ? input.pattern : null, input.glob];
  for (const t of targets) {
    if (typeof t !== 'string' || !t) continue;
    if (t.startsWith('~') || t.split(/[\\/]/).includes('..')) return 'Chỉ được dùng file trong thư mục game.';
    const rel = path.relative(root, realPath(path.resolve(root, t)));
    if (rel.startsWith('..') || path.isAbsolute(rel)) return 'Chỉ được dùng file trong thư mục game.';
  }
  return null;
}

/**
 * Chạy một lượt Claude Code trong dir. Trả { text, sessionId, usage }.
 * readOnly: chỉ được đọc file. schema: ép câu trả lời cuối theo JSON schema.
 */
export async function runClaude({ dir, prompt, system, resume, readOnly, schema, signal, onEvent = () => {}, maxTurns = 80 }) {
  const tools = readOnly ? ['Read', 'Glob'] : FILE_TOOLS;
  const abortController = new AbortController();
  signal?.addEventListener('abort', () => abortController.abort(), { once: true });
  const options = {
    cwd: dir,
    abortController,
    env: agentEnv(),
    tools,
    allowedTools: tools,
    permissionMode: 'dontAsk',
    settingSources: [],
    systemPrompt: system,
    maxTurns,
    hooks: {
      PreToolUse: [{
        hooks: [async (e) => {
          // StructuredOutput là tool nội bộ mà SDK dùng để trả JSON theo schema
          const reason = e.tool_name === 'StructuredOutput' ? null : denyReason(dir, e.tool_name, e.tool_input);
          return reason
            ? { hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: 'deny', permissionDecisionReason: reason } }
            : {};
        }],
      }],
    },
  };
  if (MODEL) options.model = MODEL;
  if (resume) options.resume = resume;
  if (schema) options.outputFormat = { type: 'json_schema', schema };

  let sessionId = resume;
  for await (const m of query({ prompt, options })) {
    if (m.type === 'system' && m.subtype === 'init') sessionId = m.session_id;
    if (m.type === 'assistant') {
      for (const b of m.message.content) if (b.type === 'tool_use') onEvent(b.name, b.input);
    }
    if (m.type === 'result') {
      if (m.subtype !== 'success' || m.is_error) {
        throw new Error(m.result || m.errors?.join('; ') || `Claude dừng: ${m.subtype}`);
      }
      const u = m.usage;
      return {
        text: m.result,
        data: m.structured_output,
        sessionId,
        usage: {
          input: u.input_tokens + (u.cache_creation_input_tokens || 0),
          cached: u.cache_read_input_tokens || 0,
          output: u.output_tokens,
          usd: m.total_cost_usd || 0,
        },
      };
    }
  }
  throw new Error('Claude kết thúc mà không trả kết quả');
}
