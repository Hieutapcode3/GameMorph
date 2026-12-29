import { STAGES } from './web/filter.js';

const checks = {
  stage: (v) => { if (!Object.hasOwn(STAGES, v)) throw new Error('Giai đoạn không hợp lệ'); return v; },
  favorite: (v) => v === true,
  picked: (v, p) => { if (v && !p.versions.some((x) => x.id === v)) throw new Error('Không tìm thấy bản này'); return v || ''; },
};

/** Chỉ nhận các mục đã biết, giá trị sai thì báo lỗi và không ghi gì. */
export function cleanMeta(body, p) {
  const out = {};
  for (const [k, v] of Object.entries(body || {})) {
    if (!Object.hasOwn(checks, k)) throw new Error(`Không sửa được mục "${k}"`);
    out[k] = checks[k](v, p);
  }
  return out;
}
