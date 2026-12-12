# Cài đặt trên Windows 10/11

## Chuẩn bị

Cài Node.js 24 LTS, pnpm 11, uv và FFmpeg. Có thể cài bằng:

```powershell
winget install OpenJS.NodeJS.LTS
winget install astral-sh.uv
winget install Gyan.FFmpeg
npm install -g pnpm@11.25.0
```

Mở terminal mới để cập nhật PATH. Kiểm tra `node --version`, `pnpm --version`,
`uv --version`, `ffmpeg -version` và `ffprobe -version`.

Trong thư mục dự án:

```powershell
powershell -ExecutionPolicy Bypass -File .\setup.ps1
powershell -ExecutionPolicy Bypass -File .\start.ps1
```

Setup cài Python 3.13 qua uv khi cần, cài dependency từ lockfile, build web/extension
và tạo database cùng dự án mẫu. Sau đó trình duyệt mở `http://127.0.0.1:8765`.
Không cần khóa API, GPU, Redis hoặc Docker. Nhấp đúp `start.bat` để mở lần sau.

## Dữ liệu và sao lưu

Database và media mặc định nằm trong `data/`. Đặt biến môi trường
`FIREFLY_DATA_DIR` thành một thư mục riêng trước khi chạy để chọn nơi lưu khác.
Không đổi đường dẫn khi server đang chạy. Dùng Xuất phim → Gói dự án di động
để tạo bản ZIP có media. Dùng Tổng quan → Khôi phục dự án để nhập lại ZIP.
JSON chỉ chứa metadata; dự án có media cần ZIP. Không xóa media gốc tự động.

## Xử lý lỗi

- Thiếu dependency: cài công cụ được nêu trong thông báo rồi chạy setup lại.
- Thiếu FFmpeg: vẫn quản lý storyboard/prompt được; cài FFmpeg để kiểm tra và dựng.
- Cổng 8765 bận: kiểm tra studio đang chạy, hoặc dừng đúng tiến trình trước khi mở.
- Không khởi động: xem `.runtime/api-error.log`; không đăng token trong `data/.api-token`.
- PowerShell chặn script: dùng lệnh có `-ExecutionPolicy Bypass` ở trên, chỉ cho lần chạy.
- Lỗi lưu 409: dự án đã thay đổi ở cửa sổ khác; giữ bản nội dung cần thiết rồi tải lại.
- Media quá lớn: mỗi lần nhập giới hạn 200 MB; tạo clip ngắn hơn hoặc proxy ngoài ứng dụng.

Dừng server đã mở bằng `stop.ps1`. Script chỉ dừng PID có đúng executable và thời
điểm khởi động được ghi lại. Dữ liệu vẫn được giữ nguyên.

## Tiện ích Chrome

Chạy `pnpm build`. Mở `chrome://extensions`, bật chế độ nhà phát triển, chọn Load
unpacked và trỏ tới `apps/extension/dist`. Mở Cài đặt studio → Tạo mã ghép đôi,
rồi nhập mã trong side panel. Mã hết hạn sau 120 giây. Có thể thu hồi trong studio.
Kết nối được lưu theo phiên Chrome. Xem [hướng dẫn cấp quyền Firefly, kiểm tra kết nối và nhận kết quả](FIREFLY_INTEGRATION_STATUS.md).

## Desktop

Khi API và Vite đang chạy, dùng `pnpm --filter @firefly/desktop dev` để mở Electron.
Build installer bằng `scripts/build-desktop.ps1` cần Windows build tools và tải các
công cụ đóng gói. Installer chưa ký số; chưa được chứng nhận cho phân phối sản xuất.
FFmpeg cài riêng, không được đóng gói trong installer.
