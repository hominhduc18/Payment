# Thanh toán MoMo + ZaloPay + VNPay

Một server Express, giao diện chung tại `/` — sandbox Việt Nam.

**📖 Hướng dẫn đầy đủ (DucDev):** [docs/HUONG-DAN-TICH-HOP-THANH-TOAN-VN.md](./docs/HUONG-DAN-TICH-HOP-THANH-TOAN-VN.md) — hoặc mở http://localhost:3000/docs/HUONG-DAN-TICH-HOP-THANH-TOAN-VN.md khi server đang chạy.

## Chạy

```bash
npm install
copy .env.example .env
# Điền VNPAY_SECURE_SECRET (email từ sandbox.vnpayment.vn)
npm start
```

**http://localhost:3000**

## Giao diện

| Trang | Mô tả |
|-------|--------|
| `/` | Chọn MoMo / ZaloPay / VNPay → thanh toán |
| `/vnpay.html` | Công cụ VNPay: query, hoàn tiền, danh sách NH |
| `/vnpay-result.html` | Kết quả sau redirect VNPay |
| `/result.html` | Kết quả MoMo / ZaloPay |

## VNPay — Cấu hình

1. Đăng ký: https://sandbox.vnpayment.vn/devreg  
2. Email nhận `secureSecret` → ghi vào `.env`:
   ```env
   VNPAY_SECURE_SECRET=...
   APP_URL=http://localhost:3000
   ```
3. Cấu hình **IPN** tại: https://sandbox.vnpayment.vn/vnpaygw-sit-testing/ipn  
   - URL: `https://<ngrok>/api/vnpay/ipn` (dev) hoặc `http://localhost:3000/api/vnpay/ipn` nếu portal cho phép  
4. Thẻ test NCB: `9704198526191432198`, 07/15, OTP: `123456`

## API VNPay

| Method | Path |
|--------|------|
| POST | `/api/vnpay/create-payment-url` |
| GET | `/api/vnpay/return` |
| GET | `/api/vnpay/ipn` |
| POST | `/api/vnpay/query` |
| POST | `/api/vnpay/refund` |
| GET | `/api/vnpay/banks` |

Thư viện: [vnpay](https://vnpay.js.org/) — `buildPaymentUrl`, `verifyReturnUrl`, `verifyIpnCall`, `queryDr`, `refund`, `getBankList`.

## Mã lỗi `vnp_ResponseCode` (thường gặp)

| Mã | Ý nghĩa |
|----|---------|
| 00 | Thành công |
| 07 | Trừ tiền thành công, nghi vấn gian lận |
| 09 | Thẻ/Tài khoản chưa đăng ký InternetBanking |
| 10 | Xác thực sai quá 3 lần |
| 11 | Hết hạn chờ thanh toán |
| 24 | Khách hủy |
| 51 | Không đủ số dư |
| 75 | Ngân hàng bảo trì |

## MoMo / ZaloPay

Xem biến `MOMO_*`, `ZALOPAY_*` trong `.env.example`.

## Cấu trúc

```
Payment/
├── server.js
├── config/vnpay.js
├── routes/vnpay/       # payment, return, ipn, query, refund, banks
├── routes/             # zalopay (gateway, qr, ...)
└── public/
```
