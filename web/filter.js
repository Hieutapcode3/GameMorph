export const STAGES = { idea: 'Ý tưởng', prototype: 'Làm mẫu', testing: 'Thử nghiệm', production: 'Sản xuất', archived: 'Lưu trữ' };
export const GENRES = ['Giải đố', 'Ghép và xếp', 'Arcade', 'Hành động', 'Bắn súng', 'Chạy né', 'Đua xe', 'Thể thao', 'Chiến thuật', 'Mô phỏng', 'Nhập vai', 'Khác'];

/** Bỏ dấu, để gõ "thuy tinh" vẫn ra "Thủy tinh". */
export const plain = (s) => String(s ?? '').toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/đ/g, 'd');
export const meta = (p) => ({ stage: 'idea', genre: 'Khác', tags: [], favorite: false, picked: '', plays: {}, ...p.meta });
export const plays = (p) => Object.values(meta(p).plays).reduce((a, b) => a + b, 0);

/** Dự án lưu trữ chỉ hiện khi chọn đúng mục Lưu trữ. */
export function filterProjects(list, { q = '', stage = '', genre = '', tag = '', favorite = false, sort = 'new' } = {}) {
  const words = plain(q).split(/\s+/).filter(Boolean);
  const order = {
    new: (a, b) => b.createdAt.localeCompare(a.createdAt),
    old: (a, b) => a.createdAt.localeCompare(b.createdAt),
    name: (a, b) => a.title.localeCompare(b.title, 'vi'),
    plays: (a, b) => plays(b) - plays(a),
  };
  return list.filter((p) => {
    const m = meta(p);
    if (stage ? m.stage !== stage : m.stage === 'archived') return false;
    if ((genre && m.genre !== genre) || (tag && !m.tags.includes(tag)) || (favorite && !m.favorite)) return false;
    const text = plain([p.title, p.dna?.key, m.genre, ...m.tags, ...p.versions.flatMap((v) => [v.title, v.control, v.howTo, v.material])].join(' '));
    return words.every((w) => text.includes(w));
  }).sort(order[sort] || order.new);
}
