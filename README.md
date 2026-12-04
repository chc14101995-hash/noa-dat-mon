# NOA · Đặt món

Khách chọn món, topping và số lượng trên điện thoại, gửi đơn rồi nhận món và thanh toán tại quầy. Trang quản lý hiển thị đơn theo ngày. Bot gửi một báo cáo vào **22:15 giờ Việt Nam** mỗi ngày, gồm số đơn, tổng giá trị đặt món, số lượng theo món và topping, cùng chi tiết từng đơn. Báo cáo dài được chia thành nhiều tin. Số điện thoại khách có thể xem trong trang quản lý.

Thực đơn có 26 lựa chọn, gồm combo nước, các loại nước, mì và hai combo trứng. Dòng “Trứng gà luộc muối tiêu” trên menu được dùng làm mô tả cho hai combo vì menu không ghi giá trứng lẻ. Topping áp dụng cho đồ uống pha ly. Giờ nhận đơn lấy từ menu. Thứ 2–6 từ 09:00 đến 22:00, thứ 7–Chủ nhật từ 08:00 đến 21:00 theo giờ Việt Nam. Số Zalo trên menu là liên hệ của quán. Bot gửi báo cáo theo ID cuộc trò chuyện được ghép riêng.

## Chạy thử trên máy

Dùng [Node.js 24](https://nodejs.org/), mở terminal tại thư mục chứa `package.json` và chạy:

```powershell
npm test
npm run preview
```

Mở [trang đặt món thử](http://127.0.0.1:4173/) và [trang quản lý thử](http://127.0.0.1:4173/admin.html). Mã quản trị thử là `noa-demo`. Đơn thử được lưu trong `noa-preview.sqlite` và bản thử chạy cả ngoài giờ. Bản thử không gửi tin Zalo.

## Triển khai lần đầu

GitHub lưu mã nguồn. Cloudflare Workers phục vụ trang đặt món, Cloudflare D1 lưu đơn và Cron Triggers chạy báo cáo. Xem [giới hạn GitHub Pages](https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits) và [hướng dẫn Cloudflare D1](https://developers.cloudflare.com/d1/get-started/).

1. Đăng nhập tài khoản Cloudflare và tạo cơ sở dữ liệu D1 tên `noa-orders` bằng các lệnh sau. Làm theo bước trình duyệt của Wrangler nếu được yêu cầu.

   ```powershell
   npx --yes wrangler@4 login
   npx --yes wrangler@4 d1 create noa-orders
   ```

2. Sao chép ID cơ sở dữ liệu từ kết quả và thay `ID_D1_CUA_BAN` ở lệnh dưới. Sau khi Wrangler triển khai xong, sao chép URL HTTPS của Worker. Có thể cần kích hoạt địa chỉ `workers.dev` trong tài khoản Cloudflare.

   ```powershell
   node scripts/set-database.mjs "ID_D1_CUA_BAN"
   npx --yes wrangler@4 d1 migrations apply DB --remote
   npx --yes wrangler@4 deploy
   ```

3. Trong Zalo, mở **Zalo Bot Manager → Tạo bot**, đặt tên chẳng hạn **Bot NOA**. Dùng bot dành riêng cho quán. Mở terminal PowerShell và chạy `pwsh -NoProfile -File ./scripts/zalo-setup.ps1`. Nhập Bot Token vào ô ẩn, rồi nhắn đúng mã do script hiển thị từ tài khoản Zalo cần nhận báo cáo vào cuộc trò chuyện riêng với bot. Script in `ZALO_CHAT_ID` khi nhận đúng mã. Xem [cách tạo bot](https://docs.zaloplatforms.com/docs/BOT/create_bot) và [API getUpdates](https://docs.zaloplatforms.com/docs/BOT/apis/getUpdates).

4. Đặt ba giá trị dưới dạng **Cloudflare Worker Secrets**. Mỗi lệnh mở ô nhập tương ứng. Dùng một mã quản trị ngẫu nhiên mạnh và lưu trong trình quản lý mật khẩu. Giữ Bot Token, mã quản trị và đơn khách ngoài GitHub.

   ```powershell
   npx --yes wrangler@4 secret put ADMIN_TOKEN
   npx --yes wrangler@4 secret put ZALO_BOT_TOKEN
   npx --yes wrangler@4 secret put ZALO_CHAT_ID
   ```

5. Mở `/admin.html` trên URL Worker, nhập mã quản trị và bấm **Gửi tin nhắn kiểm tra Zalo**. Xác nhận tài khoản nhận đã thấy tin. Trong giờ mở cửa, đặt một đơn kiểm tra và xem lại trong trang quản lý. Sau đó gửi URL gốc của Worker cho khách. Đơn kiểm tra trên Worker thật sẽ xuất hiện trong báo cáo ngày đó.

## Triển khai khi cập nhật mã nguồn

Workflow GitHub Actions đã có sẵn. Trên GitHub, thêm hai biến repository **CLOUDFLARE_ACCOUNT_ID** và **D1_DATABASE_ID**, cùng một secret repository **CLOUDFLARE_API_TOKEN** có quyền triển khai Worker và áp dụng migration cho tài khoản Cloudflare dùng ở trên. Không cần lưu thông tin Zalo trong GitHub Actions. Push lên `main` hoặc chạy workflow thủ công trong tab Actions. Nếu biến triển khai chưa có, workflow chỉ chạy kiểm tra. [Hướng dẫn Cloudflare cho GitHub Actions](https://developers.cloudflare.com/workers/ci-cd/external-cicd/github-actions/).

## Vận hành

- Dùng trang quản lý để xem đơn mới trong ngày và chuẩn bị món. Tổng trong báo cáo là giá trị đặt món, vì quán thu tiền tại quầy.
- Lịch chạy bắt đầu lúc 22:15 mỗi ngày, giờ Việt Nam. Các lượt tiếp theo trong tối kiểm tra phần chưa gửi. Hệ thống lưu dấu từng phần đã gửi. Nếu Zalo đã nhận tin nhưng kết nối bị ngắt ngay lúc trả lời, lần thử lại có thể gửi lại phần đang chờ.
- Đổi món, giá hoặc topping trong `public/menu.js`. Cập nhật thông tin giờ nhận đơn trong `src/worker.js`, `public/index.html` và lịch UTC trong `wrangler.toml` nếu cần.
