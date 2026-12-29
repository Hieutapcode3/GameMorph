const BLOCK = /(<script\b[^>]*\bid=["']tune["'][^>]*>)([\s\S]*?)(<\/script>)/i;
const HEX = /^#[0-9a-f]{6}$/i;

/** Đọc các mục chỉnh nhanh khai báo trong file game. null nếu game chưa có, ném lỗi nếu khai báo sai. */
export function readTune(html) {
  const raw = BLOCK.exec(html)?.[2];
  if (raw === undefined) return null;
  const list = JSON.parse(raw);
  if (!Array.isArray(list) || !list.length || list.length > 12) throw new Error('khối tune phải là mảng 1 đến 12 mục');
  const ids = new Set();
  return list.map((t) => {
    const { id, label, min, max, step, value } = t;
    if (!/^[a-z]\w{0,30}$/i.test(id) || ids.has(id) || typeof label !== 'string' || !label) throw new Error(`mục tune "${id}" thiếu id hoặc label hợp lệ`);
    ids.add(id);
    if (t.color) { if (!HEX.test(value)) throw new Error(`màu của "${id}" phải có dạng #rrggbb`); return { id, label, color: true, value }; }
    if (![min, max, step, value].every(Number.isFinite) || min >= max || step <= 0 || value < min || value > max) throw new Error(`mục tune "${id}" có min, max, step, value không hợp lệ`);
    return { id, label, min, max, step, value };
  });
}

/** Ghi giá trị mới vào file game. Trả { html, changed }, chỉ nhận mục đã khai báo và giá trị trong khoảng. */
export function writeTune(html, values) {
  const list = readTune(html);
  if (!list) throw new Error('Bản này chưa có bảng chỉnh');
  const changed = [];
  for (const [id, value] of Object.entries(values || {})) {
    const t = list.find((x) => x.id === id);
    if (!t || (t.color ? !HEX.test(value) : !Number.isFinite(value) || value < t.min || value > t.max)) throw new Error(`Giá trị của "${id}" không hợp lệ`);
    if (t.value !== value) { t.value = value; changed.push(t); }
  }
  const json = JSON.stringify(list, null, 1).replace(/</g, '\\u003c');
  return { html: html.replace(BLOCK, (_, open, _old, close) => `${open}\n${json}\n${close}`), changed };
}

/** Chèn vào game khi phát trong app, để thanh trượt bên ngoài chỉnh được game đang chạy cách ly. */
export const TUNE_BRIDGE = '<script>addEventListener("message",e=>{if(e.source!==parent||e.data?.gm!=="tune")return;for(const[k,v]of Object.entries(e.data.values))try{window.GM.tune(k,v)}catch(x){console.error(x)}})</script>';
