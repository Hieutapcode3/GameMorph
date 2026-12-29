---
name: "vibe-web-game"
description: "Dùng khi làm, sửa hoặc đánh giá game chạy trên web: tìm key của game, phát triển từ key đó, rồi làm game feel, tween, visual, art, fx, âm thanh cho đã."
---

# Vibe Web Game

Game hay không đến từ nhiều tính năng. Nó đến từ **một hành động sướng tay**, được phản hồi thật đã, rồi mọi thứ khác lớn lên quanh hành động đó.

Thứ tự làm: **Key → Cảm giác → Hình ảnh → Nội dung → Đánh bóng.** Key chưa vui thì chưa làm màn chơi, cửa hàng hay menu, vì chúng không cứu được một key nhạt.

Các con số trong skill này là điểm khởi đầu để chỉnh tiếp bằng mắt và tay, không phải luật.

---

## 1. Tìm key của game

Key là khoảnh khắc người chơi muốn lặp lại ngay. Viết nó thành một câu trước khi viết code:

> Người chơi **[một động từ]** để thấy **[một phản hồi đã mắt, đã tai]**, và căng vì **[một giới hạn]**.

| Game | Động từ | Phản hồi | Giới hạn |
|---|---|---|---|
| Phá công trình | Chém | Cả khối đứt đôi rồi đổ sập | Số nhát có hạn |
| Ghép số | Gộp | Hai khối nảy thành một khối to hơn | Bàn chật dần |
| Chạy né | Lách | Sượt qua chướng ngại trong gang tấc | Tốc độ tăng dần |
| Xếp hình | Thả | Khớp "cạch", cả hàng nổ | Chỗ trống ít đi |

**Kiểm tra key**
- *Thử đồ chơi:* bỏ điểm, bỏ thắng thua, còn mỗi hành động. Nghịch 30 giây có còn muốn nghịch tiếp không?
- *Thử một ngón tay:* người mới có hiểu phải làm gì trong 3 giây, không cần đọc chữ?
- *Thử tắt tiếng xem lướt:* người đứng cạnh nhìn 5 giây có hiểu chuyện gì vừa xảy ra và thấy thích mắt không?
- *Thử một câu:* phải dùng chữ "và" nhiều lần để tả thì đang có hai key. Chọn một.

**Khi người dùng chưa chắc muốn gì:** đừng tả ý tưởng bằng chữ. Làm một bản lab gồm 3-5 cơ chế chơi được ngay, đồ họa thô, chuyển qua lại bằng nút, để họ cầm thử rồi chọn. Chọn xong thì bỏ hẳn các cơ chế còn lại.

**Khi có game tham khảo:** hỏi "họ thích *cái gì* ở game đó": độ nặng khi rơi, góc camera, nhịp chơi? Lấy nguyên lý đó. Không chép nhân vật, màn chơi, logo hay hình ảnh.

**Khi làm 5 bản từ một game tham khảo:** luôn có đúng 1 bản *reskin*, 4 bản còn lại đổi vật liệu, hình ảnh và điều khiển cho khác hẳn nhau.

Bản reskin là game gốc mặc áo mới:
- *Giữ y hệt:* luật chơi, điều khiển, góc camera, nhịp chơi, cách thắng thua, cách tính điểm, các loại thử thách.
- *Chỉ đổi:* thế giới, nhân vật, vật liệu, màu, hiệu ứng, âm thanh. Vật liệu mới không được làm vật bay, nảy hay rơi khác đi.
- Không thêm luật mới, kể cả khi nghĩ ra ý hay. Ý đó để dành cho 4 bản kia.
- Nhân vật và màn chơi vẫn tự thiết kế, không chép.
- *Tự kiểm tra:* người đã quen game gốc cầm vào là chơi được ngay, không phải học lại gì.

---

## 2. Phát triển từ key

Mở rộng theo từng vòng, vòng trong vui rồi mới ra vòng ngoài:

1. **Đồ chơi:** chỉ có hành động và phản hồi.
2. **Mục tiêu:** một điều cần đạt, nhìn là biết còn bao xa.
3. **Sức ép:** một giới hạn (lượt, thời gian, chỗ trống, độ cứng).
4. **Biến tấu:** thứ mới buộc người chơi dùng *chính động từ cũ* theo cách khác.
5. **Lý do quay lại:** sao, mở khóa, kỷ lục, bộ sưu tập.

**Câu hỏi gác cổng cho mọi tính năng mới:** *nó làm key mạnh hơn, hay chỉ làm game to hơn?* Chỉ to hơn thì bỏ.

**Biến tấu mà không thêm luật mới**
- Đổi vật: chất liệu, độ cứng, trọng lượng, kích thước.
- Đổi không gian: cao, hẹp, xoay, chuyển động.
- Đổi ràng buộc: ít lượt hơn, có thứ không được đụng vào.
- Đổi hình dáng: cùng một luật, khoác lên hình ảnh bất ngờ.
- Ghép hai thứ người chơi *đã* biết.

**Nhịp màn chơi:** dạy (dễ, chỉ một thứ mới) → thử → vặn (thứ đó trong tình huống lạ) → nghỉ (một màn dễ, đã tay) → lặp lại. Độ khó đi theo răng cưa, không phải đường thẳng. Màn đầu gần như không thể thua, và phải cho thấy khoảnh khắc đẹp nhất của key.

**Cách thua:** người chơi phải thấy "suýt được" và biết lần sau làm gì khác. Chơi lại mất dưới 1 giây.

---

## 3. Game feel

Một hành động tốt có đủ năm nhịp. Khi thấy "thiếu đã", tìm xem nhịp nào đang trống:

| Nhịp | Người chơi cần cảm thấy | Cách làm |
|---|---|---|
| **1. Chạm** | Game nghe mình | Phản hồi ngay khung hình đó: sáng lên, lún xuống, đường ngắm hiện ra |
| **2. Lấy đà** | Sắp có chuyện | Co lại, kéo ngược, căng dây. Rất ngắn, không được làm trễ điều khiển |
| **3. Hành động** | Mình là người gây ra | Có vật thể hoặc vệt đi từ tay tới mục tiêu. Nhìn thấy đường đi |
| **4. Va chạm** | Nặng, thật | Lóe, bụi, mảnh vỡ, tiếng, rung, vật biến dạng, tất cả *cùng một khung hình* |
| **5. Dư âm** | Thế giới đã đổi | Mảnh lăn, bụi tan, vật lắc rồi mới yên, dấu vết còn lại |

Nhịp 5 hay bị quên nhất, mà lại là thứ làm vật có trọng lượng.

**Nguyên tắc**
- **Đúng nguyên nhân, đúng chỗ.** Chém ở đâu đứt ở đó, đánh hướng nào bay hướng đó. Hiệu ứng đẹp mà sai chỗ thì cảm giác là giả.
- **Chưa thành công cũng phải phản hồi.** Vật cứng chưa vỡ thì phải nứt, mẻ, tóe lửa, đổi tiếng. Không có gì xảy ra sẽ bị hiểu là lỗi.
- **Phân cấp độ mạnh.** Chia ba bậc nhỏ, vừa, lớn. Nếu cú nào cũng rung và nổ hết cỡ thì cú lớn không còn lớn nữa.
- **Nặng = chậm lúc bắt đầu, nhanh lúc cuối, dừng có dư chấn.** Vật rơi phải tăng tốc. Rơi đều đều trông như giấy.
- **Lệch nhịp nhau.** Mười mảnh rơi cùng lúc là một tiếng động. Mười mảnh rơi lệch 30-80 ms là một màn sụp đổ.
- **Không quá lời.** Rung, lóe, chữ bay không được che thứ người chơi cần nhìn để quyết định bước tiếp.

**Cẩn thận với slow motion.** Trên web, chậm lại rất dễ bị cảm nhận là giật lag, nhất là khi nhiều vật đang rơi. Mặc định không dùng. Muốn nhấn mạnh thì ưu tiên tiếng trầm, rung ngắn, camera nhích, thêm mảnh vỡ. Nếu dùng hit-stop thì chỉ 30-70 ms, cho một cú đơn thật lớn.

**Combo và leo thang:** tiếng cao dần, màu nóng dần, hiệu ứng to dần theo chuỗi, rồi có một cú kết rõ ràng.

---

## 4. Tween và chuyển động

Không có gì xuất hiện, biến mất hay đổi số một cách đột ngột, trừ khi cố ý gây sốc.

| Việc | Thời lượng | Easing |
|---|---|---|
| Nút bị nhấn | 60-100 ms, scale 0,94 | outQuad |
| Nút nhả | 150-200 ms | outBack |
| Vật, bảng hiện ra | 180-280 ms | outBack hoặc outCubic |
| Vật, bảng biến đi | 120-180 ms, nhanh hơn lúc vào | inCubic |
| Bay tới một chỗ (xu, điểm) | 350-600 ms, theo đường cong | inOutQuad, cuối nhanh dần |
| Số, thanh tiến độ chạy | 300-600 ms | outCubic |
| Danh sách hiện lần lượt | lệch 30-60 ms mỗi phần tử | outCubic |
| Camera đổi vị trí | 300-500 ms | inOutCubic |
| Lóe khi trúng | 50-80 ms | tắt dần |
| Rung màn hình | 120-250 ms, biên độ nhỏ | tắt theo hàm mũ |

**Chất của chuyển động**
- **Co giãn giữ thể tích:** dẹt thì phải rộng ra, dài thì phải mảnh lại. Vật mềm co giãn nhiều, đá và thép gần như không.
- **Vượt đà rồi lùi về** cho thứ vui, nhẹ. **Dừng khựng, kèm bụi** cho thứ nặng.
- **Đi theo đường cong** thay vì đường thẳng.
- **Phần phụ đến sau phần chính:** tóc, cờ, bóng, chữ trễ 50-100 ms.
- **Đứng yên vẫn sống:** thở, đung đưa rất nhẹ cho thứ cần chú ý. Chỉ một, hai thứ như vậy trên màn hình.
- **Một tính cách cho cả game:** hoặc nảy như kẹo, hoặc dứt khoát như cơ khí. Trộn lẫn sẽ thấy rời rạc.

**Luật kỹ thuật**
- Tween chỉ điều khiển *hình*. Luật chơi đổi ngay, không chờ hoạt ảnh xong.
- Tween phải cắt ngang được. Người chơi bấm tiếp thì chạy tiếp từ *trạng thái hiện tại*, không nhảy về đầu và không khóa tay họ.
- Tính theo thời gian thật, không theo số khung hình, để máy 60 Hz và 120 Hz như nhau. Bám mục tiêu mượt: `x += (dich - x) * (1 - Math.exp(-k * dt))`, k khoảng 8-15.
- Đà trôi sau khi thả tay tính từ tốc độ tay thật (quãng đường chia thời gian), có giới hạn trên.
- Không để hai tween cùng ghi một thuộc tính.
- Tôn trọng `prefers-reduced-motion`: bỏ rung và nảy, vẫn giữ phản hồi bằng màu và tiếng.

---

## 5. Visual và art

**Bắt đầu bằng một câu định hướng**, đủ cụ thể để từ chối được thứ không hợp: *"mô hình đồ chơi gỗ dưới nắng chiều"*, *"cắt giấy, bóng đổ mềm"*, *"kẹo dẻo bóng loáng trên nền tối"*. "Đẹp, hiện đại, sinh động" không phải định hướng.

Từ câu đó chốt năm thứ rồi giữ nguyên cho mọi vật, cả UI:

1. **Hình khối:** tròn thì thân thiện, vuông thì vững, nhọn thì nguy hiểm. Chọn một họ hình chủ đạo.
2. **Bảng màu:** một màu nền chiếm phần lớn, một màu phụ, một màu nhấn. *Màu nhấn chỉ dành cho thứ tương tác được hoặc quan trọng.*
3. **Ánh sáng:** một hướng nắng chính, bóng đổ rõ, viền sáng để tách vật khỏi nền. Sáng ấm thì bóng ngả lạnh.
4. **Chất liệu:** mỗi loại khác nhau cả về màu, bề mặt, *cách vỡ* và *tiếng kêu*.
5. **Độ chi tiết:** đều nhau. Một vật rất chi tiết cạnh một khối trơn làm cả hai trông sai.

**Đọc được trước, đẹp sau**
- *Thử nheo mắt / làm mờ ảnh:* còn nhận ra vật chính và chỗ cần bấm không?
- *Thử đen trắng:* vật chính có tách khỏi nền bằng độ sáng tối, không chỉ bằng màu?
- *Thử bóng đen:* từng vật có nhận ra chỉ bằng đường viền không?
- Nền nhạt, ít tương phản, có sương hoặc mờ dần. Vật chơi đậm và rõ.

**Khung hình:** vật chính chiếm khoảng 50-70% chiều quan trọng của màn hình, không bị HUD che. Camera hơi thấp làm vật trông to và nặng; nhìn từ trên giúp tính toán. Chừa chỗ cho thứ sẽ bay, đổ, nổ.

**Art làm hoàn toàn bằng code:** thế mạnh là hình khối đơn giản, bảng màu chặt, ánh sáng tốt, chuyển động hay. Đừng cố tả thực chi tiết. Thêm bậc vát cạnh, bóng tiếp đất, biến thiên màu nhẹ giữa các vật giống nhau thì hết cảm giác "khối mặc định".

**Dấu hiệu trông rẻ tiền:** gradient tím mặc định, emoji thay icon, mọi thứ bo góc và phát sáng như nhau, chữ mặc định, vật lơ lửng không có bóng, quá nhiều màu bão hòa cạnh nhau.

---

## 6. FX

- **Vật nào vỡ ra mảnh của vật đó:** gỗ tước thành dăm dài, kính thành mảnh nhọn lấp lánh, gạch thành cục và bụi, thép cong và tóe lửa.
- Một vụ nổ tốt có lớp: lóe (rất ngắn) → mảnh lớn (ít) → mảnh nhỏ (nhiều) → bụi khói (chậm, lâu) → dấu vết còn lại.
- Hạt sinh ra nhanh, chậm dần, nhỏ dần rồi mất. Không biến mất đột ngột.
- Kích thước hạt phải khác nhau. Đều tăm tắp trông như lỗi.
- Hướng văng đi theo lực tác động, không tỏa đều mọi phía.
- Hiệu ứng quan trọng phải nhìn thấy được từ *góc camera thật* và trên *nền thật* của game. Vệt sáng trên nền sáng, hoặc mặt phẳng nhìn đúng cạnh, sẽ gần như vô hình.

---

## 7. Âm thanh

Tiếng đóng góp rất lớn cho cảm giác nặng và đã, nên làm sớm chứ không để cuối.

- Mỗi hành động chính: một tiếng *gõ* ngắn (khớp khung hình va chạm), một *thân* mang chất liệu, một *đuôi* mang độ lớn.
- Đổi cao độ ngẫu nhiên khoảng 5-10% mỗi lần để không nhàm.
- Vật to thì trầm và dài, vật nhỏ thì cao và ngắn.
- Giới hạn số tiếng phát cùng lúc. Hai mươi mảnh chạm đất không phải hai mươi tiếng.
- Trình duyệt chỉ cho phát tiếng sau lần chạm đầu tiên. Luôn có nút tắt tiếng và nhớ lựa chọn.
- Game vẫn phải chơi được trọn vẹn khi tắt tiếng.

---

## 8. UI và mobile

- Vào là chơi được ngay. Dạy bằng cử chỉ mẫu trong màn 1, không bằng bảng chữ.
- HUD chỉ giữ thứ người chơi cần *lúc này*: mục tiêu, giới hạn, tiến độ.
- Nút tối thiểu 44 px, đặt trong tầm ngón cái, tránh tai thỏ và mép vuốt của điện thoại.
- Điều khiển phụ (xoay camera, phóng to) phải *nhìn thấy được*, và không ăn nhầm vào hành động chính.
- Ngón tay che mất chỗ đang chạm, nên phản hồi cần lan ra ngoài ngón tay.
- Bắt sự kiện con trỏ chung cho chuột và cảm ứng; chặn cuộn, phóng to và menu chuột phải trên vùng chơi.
- Tab bị ẩn thì tạm dừng. Tải lại trang thì giữ tiến độ.

---

## 9. Mượt là một phần của game feel

Hiệu ứng đẹp mà giật thì tệ hơn không có hiệu ứng.

- Mục tiêu 60 khung hình/giây trên điện thoại tầm trung, tức khoảng 16 ms cho mọi việc trong một khung.
- Logic chạy theo bước thời gian cố định, hình nội suy ở giữa.
- Gộp vật giống nhau vào một lần vẽ. Dùng lại hạt và mảnh vỡ thay vì tạo mới liên tục.
- Đặt trần cho số mảnh, số hạt, số tiếng. Vật đã nằm yên thì cho ngủ, không tính nữa.
- Mảnh vụn trang trí không cần vật lý thật.
- Chuẩn bị trước texture, shader và âm thanh, để lần nổ đầu tiên không khựng.
- Máy yếu thì tự giảm độ nét và bóng đổ trước, giữ nguyên cảm giác điều khiển.
- Khi bị kêu lag, *đo trước rồi mới sửa*: nghẽn ở luật chơi, vật lý hay phần vẽ?

---

## 10. Làm việc với người dùng

Làm từng bản chơi được, gửi sớm, sửa theo cảm nhận. Người dùng nói bằng cảm giác, nên dịch lại trước khi sửa:

| Họ nói | Thường có nghĩa là |
|---|---|
| "Chưa đã" | Thiếu nhịp 4 hoặc 5: va chạm quá nhẹ, hết quá nhanh |
| "Lag" | Có thể là tụt khung hình, *hoặc* slow motion, *hoặc* điều khiển trễ. Kiểm tra cả ba |
| "Không thấy gì" | Hiệu ứng có trong code nhưng không hiện trên màn hình thật |
| "Giả", "kỳ" | Kết quả không khớp nguyên nhân: sai chỗ, sai hướng, sai trọng lượng |
| "Chán" | Key yếu, hoặc các màn chỉ khác con số |
| "Dễ quá" | Thiếu quyết định thú vị, không hẳn là thiếu độ khó |
| "Xấu" | Thường là màu, ánh sáng và độ đồng bộ, ít khi do thiếu chi tiết |

- Điều người dùng đã loại bỏ thì ghi nhớ và không đưa trở lại.
- Sửa đúng gốc của lời góp ý, không đắp thêm hiệu ứng lên trên.
- Mỗi lần gửi: nói cái gì đã đổi, cần họ thử chỗ nào, và điều gì *chưa* kiểm tra được.

---

## 11. Trước khi gửi

Mở game thật, để nó chạy bình thường, chơi bằng thao tác thật. Chụp ảnh khi game đang dừng có thể giấu lỗi hiển thị.

**Key và nhịp**
- [ ] Nói được key trong một câu, và màn 1 cho thấy nó trong 10 giây đầu
- [ ] Mọi tính năng đều phục vụ key
- [ ] Trong 5 bản làm từ game tham khảo có 1 bản reskin, luật và điều khiển giống hệt game gốc
- [ ] Màn nào cũng thắng được, và khó dần có chỗ nghỉ

**Cảm giác**
- [ ] Hành động chính có đủ năm nhịp
- [ ] Hành động thất bại hoặc chưa đủ cũng có phản hồi
- [ ] Cú lớn khác hẳn cú nhỏ
- [ ] Tween không khóa điều khiển, bấm liên tục không hỏng

**Hình ảnh**
- [ ] Qua được thử nheo mắt, đen trắng, bóng đen
- [ ] Mọi vật và UI cùng một định hướng art
- [ ] Hiệu ứng nhìn thấy rõ từ góc camera thật, trên nền thật

**Chạy thật**
- [ ] Không lỗi, không vật tự đổ hay lơ lửng khi chưa làm gì
- [ ] Mượt ở lúc nhiều vật nhất, không chỉ lúc mới vào
- [ ] Dùng được bằng ngón tay, màn hình dọc, tắt tiếng, tải lại trang
- [ ] Nói rõ điều gì chưa thử, ví dụ chưa chạy trên điện thoại thật