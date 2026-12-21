# MediMarket – Sàn thương mại điện tử dụng cụ y khoa

MediMarket là bộ mã nguồn MVP full-stack bằng tiếng Việt, có giao diện responsive và máy chủ Node.js/Express. Người dùng có thể tạo tài khoản mua hàng hoặc người bán, tải ảnh sản phẩm, nhập tên/giá/số lượng, tìm kiếm sản phẩm, thêm giỏ hàng, đặt đơn COD và gửi lời nhắn cho người bán.

## 1. Chạy website trên máy tính

Yêu cầu: Node.js 18 trở lên.

```bash
npm install
```

Tạo file `.env` từ `.env.example`, đặt `JWT_SECRET` thành một chuỗi ngẫu nhiên dài. Sau đó chạy:

```bash
npm start
```

Mở trình duyệt tại `http://localhost:3000`.

## 2. Tài khoản và các luồng đã có

- Đăng ký / đăng nhập / đăng xuất.
- Chọn vai trò người mua hoặc người bán khi đăng ký. Người mua cũng có thể tạo gian hàng từ cửa sổ tài khoản.
- Người bán đăng sản phẩm với ảnh tải từ thiết bị, tên, danh mục, giá, số lượng, tình trạng, mô tả và số điện thoại.
- Người bán chỉnh sửa hoặc ẩn sản phẩm trong mục **Quản lý sản phẩm**.
- Người mua tìm kiếm, lọc theo danh mục, sắp xếp giá, lưu sản phẩm yêu thích và thêm vào giỏ hàng.
- Đặt hàng với thông tin nhận hàng; phương thức thanh toán hiện tại là COD.
- Người mua theo dõi đơn; người bán cập nhật trạng thái đơn.
- Người mua gọi điện hoặc gửi lời nhắn cho người bán.

Dữ liệu demo được đặt trong `data/store.json`. Ảnh minh họa sản phẩm nằm trong `public/assets/`; ảnh người bán tải lên được lưu trong `uploads/`.

## 3. Đưa website lên Internet

Có thể triển khai mã nguồn lên dịch vụ Node.js hosting (ví dụ Render, Railway hoặc VPS):

1. Đưa toàn bộ thư mục dự án lên GitHub.
2. Tạo dịch vụ Web Service từ repository, chọn môi trường Node.
3. Build command: `npm install`.
4. Start command: `npm start`.
5. Thêm biến môi trường `NODE_ENV=production`, `JWT_SECRET=<chuỗi-ngẫu-nhiên-dài>`.
6. Cấu hình ổ đĩa lưu trữ bền vững (persistent disk/volume) cho cả dữ liệu và ảnh. Có thể đặt `DATA_DIR` và `UPLOAD_DIR` thành các thư mục nằm trên volume đã gắn. Nếu không có ổ đĩa bền vững, dữ liệu/ảnh có thể mất khi nền tảng khởi tạo lại container.
7. Kiểm tra đăng ký, đăng nhập, tải ảnh và đặt đơn trên tên miền HTTPS sau khi triển khai.

## 4. Những phần cần tích hợp trước khi vận hành thương mại thật

Đây là bản MVP có thể chạy và thử nghiệm, chưa phải hạ tầng marketplace quy mô Shopee. Để đưa vào kinh doanh thực tế, cần bổ sung:

- Cơ sở dữ liệu chuyên dụng (PostgreSQL/MySQL), sao lưu và cơ chế giao dịch đồng thời; bản hiện tại lưu dữ liệu dạng JSON, phù hợp demo/ít người dùng.
- Cổng thanh toán (ví dụ VNPay/MoMo/OnePay) và quy trình đối soát. Hiện tại chỉ có COD, không thu tiền trực tuyến.
- Email/SMS thông báo, vận chuyển, hoàn/huỷ đơn, khiếu nại, đánh giá, phân quyền quản trị và kiểm duyệt người bán/sản phẩm.
- Bảo mật vận hành: HTTPS, giới hạn tần suất, CSRF phù hợp kiến trúc, quét tệp tải lên, log và sao lưu.
- Điều khoản sử dụng, chính sách dữ liệu cá nhân, quy trình xác minh người bán và kiểm tra giấy tờ/điều kiện lưu hành của từng nhóm thiết bị y tế.

## 5. Lưu ý quan trọng về sản phẩm y tế

Website chỉ là nền tảng kết nối. Người bán chịu trách nhiệm về tính chính xác của thông tin, nguồn gốc và tính hợp pháp của hàng hóa. Trước khi mở bán công khai, cần rà soát quy định Việt Nam hiện hành đối với trang thiết bị y tế, phân loại, số lưu hành/công bố, nhãn, quảng cáo và các nhóm hàng bị hạn chế. Không dùng bản mẫu này để đăng thuốc kê đơn, hàng giả hoặc sản phẩm chưa đủ điều kiện kinh doanh.
