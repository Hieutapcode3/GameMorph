/** Các câu hỏi khi tạo dự án. Bỏ trống mục nào thì Claude tự chọn mục đó. */
export const BRIEF = {
  dim: { label: 'Dạng hình', one: true, options: ['2D', '3D', 'Có cả 2D và 3D'] },
  art: { label: 'Phong cách art', rule: 'chỉ dùng các phong cách này, chia đều cho 5 bản; bản nào chung phong cách thì vật liệu và màu vẫn phải khác nhau', options: ['Hoạt hình', 'Cắt giấy', 'Low poly', 'Đất nặn', 'Đồ chơi gỗ', 'Pixel', 'Vẽ tay', 'Kẹo bóng', 'Neon', 'Tối giản'] },
  mood: { label: 'Không khí', options: ['Dễ thương', 'Vui nhộn', 'Thư giãn', 'Căng thẳng', 'Bí ẩn', 'Hoành tráng'] },
  control: { label: 'Kiểu điều khiển muốn có', rule: 'không áp dụng cho bản reskin; trong 4 bản còn lại, mỗi kiểu có ít nhất một bản dùng, chọn dư thì lấy các kiểu hợp nhất, còn thiếu thì dùng kiểu khác', options: ['Kéo thả', 'Kéo ná', 'Vuốt', 'Vẽ đường', 'Chạm canh nhịp', 'Giữ rồi thả', 'Xoay'] },
  change: { label: 'Mức thay đổi so với game gốc', one: true, options: ['Giữ sát luật chơi', 'Biến tấu vừa', 'Khác hẳn'] },
};
export const NOTE_MAX = 1000;

/** Chỉ nhận lựa chọn có trong danh sách, sai thì báo lỗi. */
export function cleanBrief(body = {}) {
  const out = {};
  for (const [k, { label, one, options }] of Object.entries(BRIEF)) {
    const v = body?.[k] ?? [];
    if (!Array.isArray(v) || (one && v.length > 1) || v.some((x) => !options.includes(x))) throw new Error(`Lựa chọn "${label}" không hợp lệ`);
    // shortcut: tối đa 5 vì mỗi dự án có đúng 5 bản, đổi khi số bản đổi
    if (v.length > 5) throw new Error(`"${label}" chọn tối đa 5 mục`);
    if (v.length) out[k] = [...new Set(v)];
  }
  const note = body?.note ?? '';
  if (typeof note !== 'string' || note.length > NOTE_MAX) throw new Error(`Yêu cầu thêm tối đa ${NOTE_MAX} ký tự`);
  if (note.trim()) out.note = note.trim();
  return out;
}

/** Các cặp [tên mục, nội dung, quy tắc] đã chọn. */
export const briefLines = (brief = {}) => [
  ...Object.entries(BRIEF).filter(([k]) => brief[k]?.length).map(([k, b]) => [b.label, brief[k].join(', '), b.rule]),
  ...(brief.note ? [['Yêu cầu thêm', brief.note]] : []),
];
