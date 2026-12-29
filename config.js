import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = path.dirname(fileURLToPath(import.meta.url));
export const PROJECTS = process.env.GM_DATA || path.join(ROOT, 'projects');
export const PORT = Number(process.env.GM_PORT || 7070);
export const GAME_PORT = PORT + 1;
/** Số bản viết cùng lúc. Tăng lên thì nhanh hơn nhưng tốn hạn mức gói Claude dồn dập hơn. */
export const PARALLEL = Number(process.env.GM_PARALLEL || 2);
/** Bỏ trống = model mặc định của Claude Code trên máy. */
export const MODEL = process.env.GM_MODEL || undefined;
export const MAX_REPAIRS = 2;
/** Skill mà Claude đọc trước mỗi lần lên ý tưởng, viết hoặc sửa game. */
export const SKILL_DIR = process.env.GM_SKILL || path.join(ROOT, 'skills', 'vibe-web-game');
