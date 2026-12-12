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
3. Tạo ảnh/Tạo video → chọn shot, kiểm tra prompt, sao chép và mở Firefly.
4. Tự chọn mô hình/cài đặt/ảnh tham chiếu trên Firefly rồi thực hiện tạo.
5. Tải kết quả về máy, chọn đúng shot trong studio rồi nhập media.
6. Trong Hàng đợi, gắn tài sản đúng loại và nhập credit thực tế. Sau đó kiểm tra và duyệt.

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
