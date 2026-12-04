# NOA dùng Google Sheets

Đây là mã Google Apps Script cho trang đặt món và trang thống kê của quán. Bản tĩnh trên GitHub Pages dùng để thử giao diện.

1. Chuẩn bị một Google Sheet riêng tư với tab `Đơn hàng`. Hàng 1 theo thứ tự gồm `Mã đơn`, `Ngày đặt`, `Giờ đặt`, `Tên khách`, `Món và topping`, `Số món`, `Tổng tiền (đ)`, `Ghi chú`, `Mã yêu cầu`, `Chi tiết hệ thống`.
2. Mở **Tiện ích → Apps Script** từ trang tính. Dán nội dung `Code.gs` và thay `__NOA_SHEET_ID__` bằng ID từ URL của trang tính.
3. Trong **Project Settings → Script Properties**, tạo `NOA_ADMIN_PASSWORD` với mật khẩu ngẫu nhiên từ 16 ký tự. Tài khoản đăng nhập là `admin`.
4. Trong **Deploy → New deployment → Web app**, chọn chạy dưới tài khoản chủ và cấp quyền truy cập cho mọi người nếu khách cần đặt mà không đăng nhập Google.
5. Gửi link `/exec` cho khách. Quán dùng nút **Quản trị viên** hoặc thêm `?admin=1` vào cùng link. Kiểm tra một lượt đặt và đọc lại ở cả Google Sheets lẫn trang quản trị trước khi phát link rộng.
