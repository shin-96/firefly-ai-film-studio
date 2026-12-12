# Hướng dẫn sử dụng

## Bắt đầu với dự án mẫu

Mở studio để xem **Hai con mèo và chiếc cổng sắt**: 60 phân cảnh, 180 giây, 16:9,
hai nhân vật Mập và Vằn. Hình minh họa hiện tại là phác thảo SVG gốc. Chưa có ảnh
hoặc video AI thật; ứng dụng không sử dụng credit để tạo demo.

Trong Phân cảnh, chuyển giữa Lưới, Bảng, Timeline và Sơ đồ. Nhấp một shot để sửa
thông tin bên phải. Kéo tay nắm để đổi thứ tự. Nhấp phải để nhân đôi, chia đôi hoặc
xóa shot. Lọc cảnh/trạng thái và tìm tên hoặc mô tả. Timeline dưới cùng là kế hoạch
storyboard; clip dựng thực tế được quản lý trong Dựng phim.

## Nhập bảng và xây dựng danh tính

Nhập storyboard chấp nhận XLSX/CSV. Xem trước, ánh xạ từng cột, bấm áp dụng ánh xạ,
rồi thêm hoặc thay thế storyboard. Dòng lỗi phải được sửa trước khi xác nhận.
Ví dụ Excel đúng định dạng có sẵn trong `examples/two-cats/storyboard.xlsx`.

Trong Nhân vật, Bối cảnh và Đạo cụ, chỉnh mô tả và prompt tiếng Anh. Nhập ảnh vào
Thư viện, chọn ảnh chuẩn trong bible, rồi gán nhân vật/bối cảnh/tham chiếu cho từng
shot. Thay đổi danh tính hoặc ảnh chuẩn sẽ đánh dấu shot liên quan cần kiểm tra.
Tài sản đã duyệt không bị ghi đè; nhập tệp mới để tạo phiên bản mới.

## Tạo ảnh và video bằng Firefly

1. Cài đặt → chọn mô hình, xác nhận có trong tài khoản, nhập giá hoặc ưu đãi có ngày hết hạn.
2. Tổng quan → Biên dịch prompt toàn bộ sau khi chỉnh bible và camera.
3. Chọn phân cảnh và bấm **Gửi sang Firefly**. Mở bảng tiện ích Chrome đã ghép đôi.
4. Kiểm tra mô hình, prompt và credit dự kiến. Cho phép điền, kiểm tra lại trên Firefly, tải ảnh tham chiếu nếu cần rồi tự bấm Tạo.
5. Tải kết quả về máy. Trong **Hàng đợi**, chọn **Nhập kết quả Firefly** trên đúng lượt, kiểm tra ảnh thu nhỏ và mã phân cảnh.
6. Nhập credit thực tế nếu biết, xác nhận rồi duyệt. Có thể chọn tệp từ thư mục nhận trong Thư viện. [Hướng dẫn kết nối](FIREFLY_INTEGRATION_STATUS.md).

Giá chưa biết hiển thị dấu hỏi, không được hiểu là miễn phí. Studio không tự gửi
yêu cầu tạo đến Adobe. Hủy tác vụ trong studio không hủy công việc trên Firefly.

## AI Director không cần API

Nhập hoặc dán kịch bản, tạo chỉ dẫn JSON, dán sang ChatGPT hoặc AI khác. Dán JSON
trả về vào ô bên phải, kiểm tra schema rồi nhập các shot hợp lệ. Dữ liệu không tự
động được gửi lên dịch vụ AI. Các adapter LLM tự động chưa được triển khai.

## Kiểm tra, dựng và xuất

Nhập video rồi mở Kiểm tra chất lượng. Chọn tốc độ phát, zoom và timestamp; các nút
trái/phải dùng PTS từ FFprobe. Xuất khung PNG giữ nguyên kích thước nguồn. Phân tích
cục bộ lấy 24 mẫu, chỉ đưa cảnh báo heuristic và có thể bỏ sót lỗi. Đề xuất phân cảnh
từ biến đổi pixel cần được người dùng kiểm tra lại; không phải AI mô tả nội dung.

Duyệt media rồi tạo bản dựng thô trong Dựng phim. Chỉnh in-point, thời lượng, tốc độ
và vị trí clip. Xuất MP4 hỗ trợ V1 nối tiếp với âm thanh AAC. Trong Thư viện/Âm thanh,
thêm voice hoặc nhạc vào timeline, rồi chỉnh start, in-point, duration, volume và speed
trong Dựng phim. Các track âm thanh được trộn cục bộ. Phụ đề xuất riêng SRT/VTT;
chưa nhúng vào hình. Gói ZIP giữ nguyên nguồn và toàn bộ timeline để dựng tiếp.
Phóng to nguồn chỉ được thực hiện khi bạn bật lựa chọn tương ứng.

Trong Âm thanh có thể nhập voice/music và sửa phụ đề SRT tiếng Việt. Xuất SRT/VTT
từ mục Xuất phim. Gói ZIP có media, timeline, shot list, Excel và hướng dẫn nhập
thủ công; không được coi là dự án CapCut gốc.

Ctrl+S lưu ngay; Ctrl+Z hoàn tác thao tác ứng dụng khi đang ngoài ô nhập;
Ctrl+Shift+Z làm lại. Góc trên cho biết trạng thái lưu. Đổi VI/EN và sáng/tối tại
thanh trên. Desktop hẹp tự ẩn inspector; dùng màn hình rộng để chỉnh đầy đủ shot.

Vùng Phân cảnh dùng một thanh cuộn lớn: cuộn chuột hoặc nhấp vùng này rồi dùng
Page Up/Page Down, Home/End. Tiêu đề trượt khỏi màn hình khi cuộn; thanh chọn kiểu
xem và bộ lọc cảnh vẫn nằm trên cùng. Bấm **Mở rộng** để tạm ẩn sidebar, chi tiết và
timeline, dành chỗ cho các phân cảnh. Bấm **Thu gọn** hoặc Esc để trở lại. Timeline
phân cảnh được thu sẵn; bấm thanh dưới cùng khi cần mở.

## Sửa theo nhóm và dùng lại thiết lập

Trong **Phân cảnh**, lọc theo cảnh hoặc tên rồi bấm **Sửa nhiều phân cảnh**. Chọn các phân cảnh muốn đổi thời lượng, cỡ cảnh, mô hình, ảnh tham chiếu hoặc biên dịch lại prompt. Để gộp, chọn các phân cảnh liền nhau trong cùng cảnh. Phân cảnh đầu giữ ID và thiết lập máy quay. Các clip và media được gắn lại vào phân cảnh đó. Ctrl+Z hoàn tác cả nhóm.

Trong **Cài đặt → Mẫu prompt của dự án**, lưu đoạn chỉ dẫn cho ảnh hoặc video, chọn mô hình áp dụng và dùng biến như `{lens}` hoặc `{camera}`. Biên dịch lại để áp dụng. Tab **Prompt → So sánh phiên bản prompt** hiển thị các dòng thay đổi. Khi tạo dự án, mục **Dùng dự án làm mẫu** sao chép hồ sơ nhân vật, bối cảnh, đạo cụ, mẫu prompt và thiết lập sản xuất.

## Tham chiếu và thư mục media

Duyệt ảnh trong **Thư viện** rồi chọn ảnh chuẩn trong hồ sơ. Chọn bộ ảnh tham chiếu để đối chiếu từng cặp, ghi góc nhìn, tư thế và biểu cảm. **Xuất bảng ảnh PNG** tạo tối đa 24 ảnh mỗi trang.

Trong **Cài đặt → Thư mục media dự án**, chọn thư mục cha cho các lần nhập sau. Studio tạo một thư mục con riêng. Khi mất tệp, vào **Thư viện → Kiểm tra tệp thiếu → Liên kết lại bản gốc**. Studio kiểm tra kích thước và SHA-256 trước khi khôi phục.

**Thư viện → Thư mục nhận kết quả** cập nhật danh sách mỗi 5 giây khi đang mở, hiển thị tối đa 100 tệp mới nhất. Chọn phân cảnh hoặc chỉ thư viện rồi bấm **Nhập tệp**. Tệp chưa có phân cảnh cũng có thể được gắn khi xác nhận kết quả trong hàng đợi.

## Chọn mô hình và nhận lượt thủ công

Trong **Tạo ảnh** hoặc **Tạo video**, bấm **So sánh mô hình phù hợp**. Chế độ Tiết kiệm ưu tiên ưu đãi không giới hạn đã xác nhận. Cân bằng ưu tiên chất lượng cho cảnh có lời thoại, nhiều nhân vật hoặc chuyển động phức tạp. Chất lượng xếp theo điểm do bạn đặt. Studio xét khả năng của mô hình, ngân sách dự phòng và các lượt đang chờ.

Trong **Hàng đợi**, xác nhận cấu hình và giá sau khi kiểm tra trên Firefly. **Điều phối hàng đợi** cho phép đặt ưu tiên, chọn tác vụ phải làm trước, giới hạn số lượt đồng thời và số lượt mỗi phút. **Nhận lượt thủ công tiếp theo** đánh dấu lượt bạn sẽ thực hiện. Tạo trên Firefly, nhập kết quả rồi ghi credit thực dùng. **Chuẩn bị lượt tiếp theo** tạo phiên bản mới. Báo cáo trong Cài đặt cho phép xem chi phí theo cảnh, mô hình, tháng UTC và lượt tạo.

## Bản nháp Ollama

Trong **AI Director → Dùng mô hình Ollama trên máy**, tìm mô hình đã cài rồi chọn **Tạo bản nháp để duyệt**. Studio kết nối dịch vụ tại `127.0.0.1:11434`. Kiểm tra JSON và bấm **Nhập phân cảnh** khi muốn thêm vào storyboard. Luồng sao chép chỉ dẫn và nhập JSON dùng được trên máy chưa có mô hình.
