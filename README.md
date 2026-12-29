# GameMorph

Dán link một game, Claude trên máy bạn viết ra 5 bản game web chơi được.

## Chạy trên Windows
1. Cần Node.js 22 trở lên, Edge hoặc Chrome, và tài khoản Claude. Đăng nhập ngay trong app, ở mục Cấu hình agent.
2. Bấm đúp `start.bat`. Lần đầu máy sẽ tải thư viện.
3. Trang mở ở http://localhost:7070. Dự án Mr Bullet đã có sẵn 5 bản.

## Trong thư mục có gì
- `web/`: trang web. Chạy bằng app thì hiện các dự án trong `projects/` và có nút Tạo dự án: dán link, rồi chọn 2D hoặc 3D, phong cách art, không khí, kiểu điều khiển, mức thay đổi (sửa danh sách trong `web/brief.js`). Đưa cả thư mục lên hosting tĩnh thì hiện các dự án trong `web/projects.json`, chỉ xem và chơi. Trước khi đưa lên, bấm đúp `cap-nhat-web.bat` (code ở `publish.js`) để chép mọi bản chơi được từ `projects/` sang `web/`.
- `web/filter.js`: giai đoạn, thể loại, lọc và tìm kiếm. `meta.js`: kiểm tra dữ liệu trước khi lưu.
- `tune.js`: bảng chỉnh nhanh. `share.js`: link chia sẻ. `export.js`: gói game thành một file. `art.js`: nhờ Codex vẽ hình. `web/lib/qrcode.js`: thư viện vẽ mã QR (MIT).
- Bố cục theo mẫu dashboard-01 và sidebar-08 của shadcn/ui: thanh bên chứa dự án và các bản, khung điện thoại trên nền lấy từ ảnh game, bảng chỉnh bên phải. Viết bằng CSS thường trong `web/index.html`. Biểu tượng của Lucide (giấy phép ở `web/lib/lucide-LICENSE.txt`).
- `server.js`, `pipeline.js`, `ai.js`, `ref.js`, `playtest.js`, `prompts.js`: phần đọc link, gọi Claude viết game và chơi thử.
- `projects/`: các dự án app đã tạo. `projects/<dự án>/history/` giữ mọi mốc của từng bản.

## Skill
Tab Skill là cẩm nang `vibe-web-game` mà Claude đọc trước mỗi lần lên ý tưởng, viết và sửa game. Sửa ngay trên web, nạp file SKILL.md, hoặc sửa thẳng `skills/vibe-web-game/SKILL.md`. Mỗi lần lưu là một bản, mở lại được bản cũ. Lịch sử từng game ghi rõ mốc đó làm với skill bản nào.

## Duyệt ý tưởng
Dán link xong, Claude lên 5 ý tưởng và dừng lại chờ bạn. Ý tưởng đầu là bản reskin: giữ nguyên luật chơi và điều khiển của game gốc, chỉ đổi visual và art. Bốn ý tưởng còn lại khác hẳn. Đổi hoặc bỏ từng ý tưởng, rồi bấm viết game.

## Tinh chỉnh, điện thoại, lai bản
- Tab Tinh chỉnh: kéo thanh trượt là game đổi ngay, bấm lưu để thành mốc mới. Không dùng Claude.
- Lai hai bản: lấy cách chơi của bản này, hình ảnh của bản kia, ra một bản mới.
- Tự sửa file `index.html` trong thư mục một bản thì lần mở app sau sẽ thành mốc mới.

## Chia sẻ
Nút Chia sẻ dưới khung game có ba cách:
- Điện thoại cùng Wi-Fi: quét mã QR. App chỉ mở cổng 7072 cho mạng trong nhà khi bạn bấm.
- Link công khai: cho người ở xa, tự tắt sau 30 phút. Cần cài một lần: `winget install --id Cloudflare.cloudflared`. Người ngoài chỉ xem được đúng bản đã chia sẻ.
- Một file HTML: gửi file, mở bằng trình duyệt là chơi, không cần mạng.

## Độ mượt
Mỗi lần chơi thử, máy ghi số khung hình mỗi giây ở lúc nặng nhất, trên máy này và khi giả lập điện thoại tầm trung. Bản cũ chưa có số thì bấm Đo độ mượt ở tab Tổng quan.

## Hình do AI vẽ
Tab Hình nhờ Codex vẽ 2 hình, bạn chọn một rồi Claude đưa vào game. Dùng gói ChatGPT, không dùng API key. Cài và đăng nhập Codex ở mục Cấu hình agent.

## Cấu hình agent
Mục Cấu hình agent ở thanh bên cho biết máy đã có Claude CLI và Codex CLI chưa, đang dùng tài khoản nào, và có nút cài, đăng nhập, chuyển tài khoản, đăng xuất. App viết game bằng bản Claude đi kèm, dùng chung phiên đăng nhập với Claude CLI trên máy, nên đăng xuất ở đây là đăng xuất cả máy. Code ở `agents.js`.

## Chat và lịch sử
Mở một bản, chọn tab Chat rồi nhắn điều muốn đổi. Claude sửa, chơi thử mọi màn, đạt thì game tự cập nhật thành mốc mới, không đạt thì game giữ nguyên. Tab Lịch sử để xem và quay về mốc cũ.

## Chỉnh khi cần (biến môi trường)
- `GM_PARALLEL`: số bản viết cùng lúc, mặc định 2.
- `GM_MODEL`: model dùng để viết, bỏ trống là theo Claude Code trên máy.
- `GM_PORT`: cổng, mặc định 7070 (game ở 7071, chia sẻ ở 7072 và 7073).

Dữ liệu nằm trong thư mục `projects`. Kiểm tra code: `npm test`.
