# Hướng dẫn tích hợp cổng thanh toán VN

> **Tác giả:** DucDev  
> **Phiên bản:** 1.0.0  
> **Ngày tạo:** 29/05/2026  
> **Stack:** Node.js >= 18 · Express 4.x  
> **Repo mẫu:** `payment-gateway-vn` (thư mục gốc project này)

---

## Mục lục

- [0. Giới thiệu](#0-giới-thiệu)
- [1. Chuẩn bị môi trường](#1-chuẩn-bị-môi-trường)
- [2. Tích hợp MoMo](#2-tích-hợp-momo)
  - [2.1 Đăng ký & credentials sandbox](#21-đăng-ký--lấy-credentials-sandbox)
  - [2.2 Luồng thanh toán](#22-luồng-thanh-toán)
  - [2.3 Tạo payment request](#23-tạo-payment-request)
  - [2.4 Xử lý redirect (returnUrl)](#24-xử-lý-redirect-returnurl)
  - [2.5 Xử lý IPN (notifyUrl)](#25-xử-lý-ipn-notifyurl)
  - [2.6 Test với ngrok](#26-test-với-ngrok)
  - [2.7 Bảng mã lỗi MoMo](#27-bảng-mã-lỗi-momo-thường-gặp)
- [3. Tích hợp ZaloPay](#3-tích-hợp-zalopay)
  - [3.1 Đăng ký & credentials sandbox](#31-đăng-ký--lấy-credentials-sandbox)
  - [3.2 Tổng quan 8 mô hình tích hợp](#32-tổng-quan-8-mô-hình-tích-hợp)
  - [3.3 Cổng ZaloPay](#33-cổng-zalopay-phổ-biến-nhất)
  - [3.4 Thanh toán QR](#34-thanh-toán-qr)
  - [3.5 QuickPay — POS](#35-quickpay--pos)
  - [3.6 Xử lý Callback](#36-xử-lý-callback-key2-verify)
  - [3.7 Query & Hoàn tiền](#37-query-đơn-hàng--hoàn-tiền)
  - [3.8 Bảng mã lỗi ZaloPay](#38-bảng-mã-lỗi-zalopay)
- [4. Tích hợp VNPay](#4-tích-hợp-vnpay)
  - [4.1 Đăng ký sandbox](#41-đăng-ký-sandbox--nhận-credentials-qua-email)
  - [4.2 Dùng thư viện vnpay](#42-dùng-thư-viện-vnpay-npm)
  - [4.3 Tạo payment URL](#43-tạo-payment-url)
  - [4.4 Return URL vs IPN](#44-xử-lý-return-url-vs-ipn--sự-khác-biệt-quan-trọng)
  - [4.5 Verify IPN](#45-verify-ipn--các-trường-hợp-lỗi)
  - [4.6 Query giao dịch](#46-query-giao-dịch-querydr)
  - [4.7 Hoàn tiền](#47-hoàn-tiền)
  - [4.8 Danh sách ngân hàng](#48-lấy-danh-sách-ngân-hàng-getbanklist)
  - [4.9 Thẻ test sandbox](#49-thẻ-test-sandbox-vnpay)
  - [4.10 Bảng mã lỗi vnp_ResponseCode](#410-bảng-mã-lỗi-vnp_responsecode)
- [5. IPN chung — Best Practices](#5-xử-lý-ipn-chung--best-practices)
- [6. Tích hợp vào một project duy nhất](#6-tích-hợp-vào-một-project-duy-nhất)
- [7. Checklist production](#7-checklist-trước-khi-lên-production)
- [8. Tài nguyên tham khảo](#8-tài-nguyên-tham-khảo)

---

## 0. Giới thiệu

Mình viết tài liệu này vì khi mới tích hợp thanh toán VN, docs rải rác 3 nơi, mỗi cổng một kiểu ký chữ ký — dễ nhầm MAC với HMAC, returnUrl với IPN. Mục tiêu: **một dev mới clone repo, đọc doc, chạy được sandbox end-to-end**.

### Tổng quan 3 cổng

| Cổng | Điểm mạnh | Sandbox |
|------|-----------|---------|
| **MoMo** | Ví phổ biến, UX quen thuộc người VN | Credentials công khai, dễ test |
| **ZaloPay** | Nhiều kênh (cổng, QR, App-to-App, QuickPay) | App ID `2553` + key công khai |
| **VNPay** | Ngân hàng + thẻ + QR, doanh nghiệp hay dùng | Đăng ký email, có thư viện npm |

### So sánh nhanh

| Tiêu chí | MoMo | ZaloPay | VNPay |
|----------|------|---------|-------|
| Phí (tham khảo, tùy hợp đồng) | ~1–2% | ~1–2% | ~1–2% + phí NH |
| Độ khó tích hợp | Trung bình (ký HMAC thủ công) | Trung bình (MAC pipe-separated) | **Dễ hơn** nếu dùng lib `vnpay` |
| Sandbox dễ nhất | ⭐⭐⭐ | ⭐⭐⭐ | ⭐⭐ (cần đăng ký + whitelist URL) |
| IPN bắt buộc | Có (`notifyUrl`) | Có (`callback`) | Có (`/ipn`) |

### Khi nào dùng cổng nào?

- **MoMo** — App/ web bán lẻ B2C, user trẻ, muốn ví + QR trong một luồng.
- **ZaloPay** — Đã có ecosystem Zalo, cần QR tại quầy, App-to-App, hoặc POS QuickPay.
- **VNPay** — Doanh nghiệp cần thẻ ATM nội địa, nhiều ngân hàng, báo cáo kế toán quen VNPay.

**✅ Checkpoint**
- [ ] Hiểu khác biệt redirect (user thấy) vs IPN (server gọi server)
- [ ] Chọn được cổng phù hợp use case

---

## 1. Chuẩn bị môi trường

Dev local không có domain public — cổng thanh toán **không gọi được** `localhost` cho IPN. Vì vậy mình luôn chuẩn bị ngrok (hoặc Cloudflare Tunnel) trước khi code IPN.

### Yêu cầu

- **Node.js >= 18**
- **npm** hoặc yarn
- **ngrok** (hoặc tunnel tương đương) — test IPN/callback
- Tài khoản sandbox từng cổng (mục 2.1, 3.1, 4.1)

### Cài dependencies

```bash
npm init -y
npm install express axios cors dotenv uuid node-rsa vnpay
```

| Package | Vai trò |
|---------|---------|
| `express` | HTTP server |
| `axios` | Gọi API MoMo / ZaloPay |
| `crypto` (built-in) | HMAC-SHA256 |
| `uuid` | `requestId` MoMo |
| `node-rsa` | QuickPay ZaloPay (RSA encrypt) |
| `vnpay` | Build URL, verify IPN/return, query, refund |

### Cấu trúc thư mục đề xuất

```
payment-gateway-vn/
├── server.js                 # Entry + MoMo inline
├── .env                      # KHÔNG commit
├── .env.example
├── config/
│   ├── zalopay.js            # MAC, generateTransId
│   └── vnpay.js              # Khởi tạo VNPay instance
├── routes/
│   ├── gateway.js            # ZaloPay cổng
│   ├── qr.js                 # ZaloPay QR
│   ├── callback.js           # ZaloPay IPN
│   └── vnpay/
│       ├── payment.js
│       ├── return.js
│       ├── ipn.js
│       ├── query.js
│       ├── refund.js
│       └── banks.js
├── services/
│   ├── createOrder.js
│   └── vnpayOrderStore.js
├── public/
│   ├── index.html            # Checkout thống nhất
│   └── assets/logos/
└── docs/
    └── HUONG-DAN-TICH-HOP-THANH-TOAN-VN.md
```

### File `.env` mẫu (đầy đủ 3 cổng)

```env
PORT=3000

# --- MoMo Sandbox (công khai trên docs MoMo) ---
MOMO_PARTNER_CODE=MOMO
MOMO_ACCESS_KEY=F8BBA842ECF85
MOMO_SECRET_KEY=K951B6PE1waDMi640xX08PD3vg6EkVlz
MOMO_REDIRECT_URL=http://localhost:3000/result.html
MOMO_NOTIFY_URL=https://YOUR-NGROK.ngrok-free.app/api/payment/momo/notify

# --- ZaloPay Sandbox ---
ZALOPAY_APP_ID=2553
ZALOPAY_KEY1=PcY4iZIKFCIdgZvA6ueMcMHHUbRLYjPL
ZALOPAY_KEY2=kLtgPl8HHhfvMuDHPwKfgfsY4Ydm9eIz
ZALOPAY_BASE_URL=https://sb-openapi.zalopay.vn/v2
ZALOPAY_CALLBACK_URL=https://YOUR-NGROK.ngrok-free.app/api/zalopay/callback
ZALOPAY_REDIRECT_URL=http://localhost:3000/api/zalopay/redirect

# --- VNPay Sandbox (secret qua email sau đăng ký) ---
VNPAY_TMN_CODE=YOUR_TMN_CODE
VNPAY_SECURE_SECRET=YOUR_HASH_SECRET
VNPAY_HOST=https://sandbox.vnpayment.vn
APP_URL=http://localhost:3000
# Production / Render:
# APP_URL=https://apiito.onrender.com
# VNPAY_RETURN_URL=https://apiito.onrender.com/api/payment/vnpay-return
```

> **WARNING:** Không commit `.env`, không đưa `secretKey` / `KEY1` / `VNPAY_SECURE_SECRET` ra frontend.

**✅ Checkpoint**
- [ ] `npm install` xong, không lỗi
- [ ] Copy `.env.example` → `.env`
- [ ] Cài ngrok, biết URL public dạng `https://xxxx.ngrok-free.app`

---

## 2. Tích hợp MoMo

MoMo dùng REST JSON + chữ ký HMAC-SHA256. Phần hay sai nhất là **thứ tự field trong rawSignature** — sai một ký tự là `resultCode != 0`.

### 2.1 Đăng ký & lấy credentials sandbox

1. Vào [developers.momo.vn](https://developers.momo.vn) → tạo app sandbox.
2. Lấy `partnerCode`, `accessKey`, `secretKey`.
3. Sandbox mặc định (docs công khai):
   - `partnerCode`: `MOMO`
   - `accessKey`: `F8BBA842ECF85`
   - `secretKey`: `K951B6PE1waDMi640xX08PD3vg6EkVlz`
4. Endpoint tạo đơn: `https://test-payment.momo.vn/v2/gateway/api/create`

### 2.2 Luồng thanh toán

```
[Browser] --POST /api/payment/momo--> [Backend]
    Backend ký HMAC → POST MoMo API → nhận payUrl
[Browser] <-- payUrl -- redirect --> [MoMo Gateway]
    User thanh toán
[MoMo] --GET redirectUrl--> [Browser/result.html]     (user thấy)
[MoMo] --POST notifyUrl-->  [Backend IPN]             (server xác nhận)
```

User có thể đóng tab trước khi về `returnUrl` — **chỉ IPN mới đáng tin** để cập nhật đơn.

### 2.3 Tạo payment request

#### Giải thích field quan trọng

| Field | Ý nghĩa |
|-------|---------|
| `partnerCode` | Mã merchant MoMo cấp |
| `accessKey` | Public key phía merchant (dùng trong chuỗi ký) |
| `secretKey` | **Chỉ server** — ký HMAC, không gửi trong body |
| `requestType` | Sandbox: `payWithMethod` (mở full phương thức) |
| `orderId` | Mã đơn **duy nhất** phía bạn |
| `requestId` | UUID mỗi request — chống replay |
| `amount` | Số nguyên VND (50000 = 50.000đ) |
| `redirectUrl` | User quay về sau thanh toán |
| `ipnUrl` | MoMo POST kết quả (HTTPS public) |
| `extraData` | Base64 tùy chọn, thường để `''` |
| `signature` | HMAC-SHA256 hex của rawSignature |

#### Cách tạo HMAC-SHA256

```javascript
const crypto = require('crypto');

function signCreateRequest(params, secretKey) {
  // Thứ tự field BẮT BUỘC theo docs MoMo v2
  const rawSignature =
    'accessKey=' + params.accessKey +
    '&amount=' + params.amount +
    '&extraData=' + params.extraData +
    '&ipnUrl=' + params.ipnUrl +
    '&orderId=' + params.orderId +
    '&orderInfo=' + params.orderInfo +
    '&partnerCode=' + params.partnerCode +
    '&redirectUrl=' + params.redirectUrl +
    '&requestId=' + params.requestId +
    '&requestType=' + params.requestType;

  const signature = crypto
    .createHmac('sha256', secretKey)
    .update(rawSignature)
    .digest('hex');

  return { rawSignature, signature };
}
```

#### Code ví dụ đầy đủ (Express route)

```javascript
const axios = require('axios');
const { v4: uuidv4 } = require('uuid');

app.post('/api/payment/momo', async (req, res) => {
  const amount = parseInt(req.body.amount, 10);
  const orderInfo = String(req.body.orderInfo).trim().slice(0, 255);

  const requestId = uuidv4();
  const orderId = 'MOMO_' + Date.now();

  const signParams = {
    accessKey: process.env.MOMO_ACCESS_KEY,
    amount: String(amount),
    extraData: '',
    ipnUrl: process.env.MOMO_NOTIFY_URL,
    orderId,
    orderInfo,
    partnerCode: process.env.MOMO_PARTNER_CODE,
    redirectUrl: process.env.MOMO_REDIRECT_URL,
    requestId,
    requestType: 'payWithMethod'
  };

  const { signature } = signCreateRequest(signParams, process.env.MOMO_SECRET_KEY);

  const momoBody = {
    ...signParams,
    partnerName: 'Demo',
    storeId: 'Store1',
    lang: 'vi',
    autoCapture: true,
    amount, // số nguyên trong JSON body
    signature
  };

  const { data } = await axios.post(
    'https://test-payment.momo.vn/v2/gateway/api/create',
    momoBody,
    { headers: { 'Content-Type': 'application/json' } }
  );

  if (data.resultCode !== 0) {
    return res.status(502).json({ success: false, message: data.message });
  }

  // Lưu orderId + amount vào DB trước khi redirect
  res.json({ success: true, payUrl: data.payUrl, orderId });
});
```

> **TIP:** Log `rawSignature` khi debug — so sánh từng field với MoMo Partner Portal.

### 2.4 Xử lý redirect (returnUrl)

MoMo redirect user về URL bạn khai báo kèm query params (`orderId`, `resultCode`, `signature`, ...).

- `resultCode === 0` → thanh toán thành công **có thể**
- Dùng để **hiển thị UI** ("Cảm ơn bạn"), không dùng để fulfill đơn hàng

```javascript
app.get('/api/payment/momo/return', (req, res) => {
  const payload = req.query;
  const valid = verifyCallbackSignature(payload, process.env.MOMO_SECRET_KEY);

  if (!valid) {
    return res.redirect('/result.html?status=invalid_signature');
  }

  const ok = Number(payload.resultCode) === 0;
  res.redirect('/result.html?status=' + (ok ? 'success' : 'failed') + '&orderId=' + payload.orderId);
});
```

Chuỗi ký callback khác create — có thêm `message`, `transId`, `payType`, ...

### 2.5 Xử lý IPN (notifyUrl)

**Tại sao IPN quan trọng hơn returnUrl?** MoMo gọi server bạn trực tiếp (POST JSON). User không cần mở lại trang web. Đây là nguồn truth để: kích hoạt subscription, gửi email, trừ kho.

```javascript
app.post('/api/payment/momo/notify', (req, res) => {
  const payload = req.body;

  if (!verifyCallbackSignature(payload, process.env.MOMO_SECRET_KEY)) {
    return res.status(400).json({ message: 'Invalid signature' });
  }

  if (Number(payload.resultCode) === 0) {
    // TODO: idempotent update DB — xem mục 5
    updateOrderPaid(payload.orderId, payload.transId);
  }

  // MoMo yêu cầu HTTP 204 hoặc JSON xác nhận
  return res.status(204).send();
});
```

> **NOTE:** Verify chữ ký IPN **giống** verify return — cùng hàm `signCallbackPayload`.

### 2.6 Test với ngrok

```bash
npm start
ngrok http 3000
```

Cập nhật `.env`:

```env
MOMO_NOTIFY_URL=https://abc123.ngrok-free.app/api/payment/momo/notify
```

Restart server → tạo đơn → thanh toán sandbox → xem log terminal có `[MoMo] IPN`.

### 2.7 Bảng mã lỗi MoMo thường gặp

| resultCode | Ý nghĩa | Gợi ý xử lý |
|------------|---------|-------------|
| 0 | Thành công | Redirect payUrl |
| 20 | Bad request / sai chữ ký | Kiểm tra rawSignature |
| 40 | Request bị từ chối | Sai partnerCode / amount |
| 1001 | Timeout | Retry có backoff |
| 1003 | Hủy giao dịch | User cancel |
| 2001 | Sai thông tin đơn | orderId trùng hoặc amount = 0 |

**✅ Checkpoint**
- [ ] Tạo được `payUrl`, redirect MoMo sandbox
- [ ] IPN nhận POST qua ngrok, verify signature OK
- [ ] Return URL hiển thị kết quả (chưa cập nhật business logic ở đây)

---

## 3. Tích hợp ZaloPay

ZaloPay có **nhiều kênh** hơn MoMo. Mình tập trung Cổng + QR + Callback; QuickPay POS cần thêm RSA.

### 3.1 Đăng ký & lấy credentials sandbox

Sandbox **công khai** (docs ZaloPay):

| Biến | Giá trị sandbox |
|------|-----------------|
| `app_id` | `2553` |
| `key1` | `PcY4iZIKFCIdgZvA6ueMcMHHUbRLYjPL` |
| `key2` | `kLtgPl8HHhfvMuDHPwKfgfsY4Ydm9eIz` |
| Base URL | `https://sb-openapi.zalopay.vn/v2` |

Đăng ký merchant thật: [docs.zalopay.vn](https://docs.zalopay.vn)

### 3.2 Tổng quan 8 mô hình tích hợp

Theo docs ZaloPay, merchant có thể chọn:

| # | Mô hình | Mô tả ngắn | Use case |
|---|---------|------------|----------|
| 1 | **Cổng ZaloPay** | Redirect `order_url` | Web checkout phổ biến nhất |
| 2 | **QR thanh toán** | API trả `qr_code` | Kiosk, desktop show QR |
| 3 | **App-to-App** | Deeplink / `zp_trans_token` | Mobile app mở ví ZaloPay |
| 4 | **Mobile Web** | Trang ZaloPay trong WebView | In-app browser |
| 5 | **QuickPay** | Quét mã ví khách (POS) | Cửa hàng vật lý |
| 6 | **QR tại quầy** | Merchant hiển thị QR cố định | Thu tiền offline |
| 7 | **Subscription** | Thanh toán định kỳ | SaaS (cần hợp đồng) |
| 8 | **Split payment** | Chia doanh thu | Marketplace |

Repo mẫu implement: **Cổng**, **QR**, **App-to-App**, **QuickPay** skeleton.

### 3.3 Cổng ZaloPay (phổ biến nhất)

Phần này mình hay bị bug nhất — **MAC** là chữ ký để ZaloPay biết request từ server bạn.

**Công thức mac_input (create order):**

```
app_id|app_trans_id|app_user|amount|app_time|embed_data|item
```

**MAC** = `HMAC-SHA256(key1, mac_input)` → hex lowercase.

```javascript
const crypto = require('crypto');

function buildMacInputCreate(order) {
  return [
    order.app_id,
    order.app_trans_id,
    order.app_user,
    order.amount,
    order.app_time,
    order.embed_data,
    order.item
  ].join('|');
}

function createHMAC(key, data) {
  return crypto.createHmac('sha256', key).update(data, 'utf8').digest('hex');
}

// app_trans_id: yyMMdd_xxxxxx (6 số random)
const app_trans_id = '250529_123456';
const app_time = Date.now();

const order = {
  app_id: 2553,
  app_trans_id,
  app_user: 'user123',
  amount: 50000,
  app_time,
  embed_data: JSON.stringify({ redirecturl: 'http://localhost:3000/api/zalopay/redirect' }),
  item: JSON.stringify([{ itemid: 'k1', itemname: 'SP demo', itemprice: 50000, itemquantity: 1 }])
};

const mac = createHMAC(process.env.ZALOPAY_KEY1, buildMacInputCreate(order));

// POST https://sb-openapi.zalopay.vn/v2/create
const body = { ...order, description: 'Thanh toán demo', bank_code: '', mac };
// Response: data.order_url → redirect user
```

| Field | Ghi chú |
|-------|---------|
| `app_trans_id` | Unique, format `yyMMdd_` + 6 số |
| `embed_data` | JSON string, có thể chứa `redirecturl` |
| `item` | JSON array string — bắt buộc hợp lệ |
| `bank_code` | `zalopayapp`, `ATM`, `CC` hoặc rỗng |

### 3.4 Thanh toán QR

Gọi endpoint QR (v2), response có `qr_code` — render bằng thư viện QR frontend:

```javascript
// Frontend
const res = await fetch('/api/zalopay/qr/create', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ amount: 50000, description: 'Demo QR' })
});
const { data } = await res.json();
new QRCode(document.getElementById('qr'), { text: data.qr_code, width: 220, height: 220 });
```

User quét bằng app ngân hàng / ZaloPay → ZaloPay gọi **callback** khi thành công.

### 3.5 QuickPay — POS

QuickPay: merchant quét `payment_code` từ ví khách. Cần **RSA encrypt** `payment_code` bằng public key ZaloPay cấp.

```javascript
const NodeRSA = require('node-rsa');

function encryptPaymentCode(paymentCode, publicKeyPem) {
  const key = new NodeRSA(publicKeyPem, 'pkcs8-public-pem');
  key.setOptions({ encryptionScheme: 'pkcs1' });
  return key.encrypt(paymentCode, 'base64');
}
```

> **NOTE:** Sandbox QuickPay cần đăng ký thêm RSA key trên portal ZaloPay.

### 3.6 Xử lý Callback (key2 verify)

ZaloPay POST `callback` với body JSON. Verify bằng **KEY2** (khác KEY1):

```
data = JSON.stringify(callbackDataObject) // theo docs
mac = HMAC-SHA256(key2, data)
```

```javascript
app.post('/api/zalopay/callback', (req, res) => {
  const { data, mac } = req.body;
  const expected = createHMAC(process.env.ZALOPAY_KEY2, data);

  if (mac !== expected) {
    return res.json({ return_code: -1, return_message: 'mac not equal' });
  }

  const result = JSON.parse(data);
  // result.status === 1 → thành công
  // Cập nhật đơn theo app_trans_id

  return res.json({ return_code: 1, return_message: 'success' });
});
```

### 3.7 Query đơn hàng & Hoàn tiền

**Query** — tra trạng thái khi callback trễ:

```
POST /v2/query
mac_input = app_id|app_trans_id|key1
```

**Refund:**

```
POST /v2/refund
m_refund_id: yyMMdd_appId_xxxxxxxxxx
```

Repo: `/api/zalopay/query`, `/api/zalopay/refund`.

### 3.8 Bảng mã lỗi ZaloPay

| return_code / status | Ý nghĩa |
|----------------------|---------|
| 1 | Thành công |
| 2 | Thất bại |
| 3 | Đơn chưa thanh toán |
| -49 | Mac không khớp |
| -54 | App trans id trùng |
| -63 | Hết hạn đơn |

**✅ Checkpoint**
- [ ] Cổng redirect được `order_url`
- [ ] QR hiển thị, callback verify KEY2 OK
- [ ] Query trả status đúng sau thanh toán

---

## 4. Tích hợp VNPay

VNPay là cổng “enterprise” — nhiều ngân hàng, IPN chuẩn, có npm package giúp đỡ ký hash thủ công.

### 4.1 Đăng ký sandbox & nhận credentials qua email

1. https://sandbox.vnpayment.vn/devreg — điền form merchant test.
2. Email nhận **TMN Code** + **Hash Secret** (Secure Secret).
3. Portal cấu hình: https://sandbox.vnpayment.vn/merchantv2/
   - Đăng ký **website / return URL**
   - Cấu hình **IPN URL** (phải khớp 100% với code)

> **WARNING:** Lỗi *"Website này chưa được phê duyệt"* = return URL chưa whitelist trên portal, hoặc `TMN_CODE` / secret sai ký tự.

### 4.2 Dùng thư viện `vnpay` (npm)

**Tại sao dùng lib thay vự tự viết?**

- VNPay hash **rất nhiều field**, sort alphabet, encode URL — sai một param là fail checksum.
- Lib `vnpay` đã handle `buildPaymentUrl`, `verifyIpnCall`, `queryDr`, `refund`.
- Docs: https://vnpay.js.org/

```javascript
const { VNPay, HashAlgorithm, VnpLocale, ProductCode, dateFormat } = require('vnpay');

const vnpay = new VNPay({
  tmnCode: process.env.VNPAY_TMN_CODE,
  secureSecret: process.env.VNPAY_SECURE_SECRET,
  vnpayHost: process.env.VNPAY_HOST,
  testMode: true,
  hashAlgorithm: HashAlgorithm.SHA512
});
```

### 4.3 Tạo payment URL

```javascript
const txnRef = 'VNP_' + Date.now();
const amount = 50000; // lib nhân 100 → 5000000 (đơn vị ×100)

const paymentUrl = vnpay.buildPaymentUrl({
  vnp_Amount: amount,
  vnp_TxnRef: txnRef,
  vnp_OrderInfo: 'Thanh toan don hang demo',
  vnp_ReturnUrl: 'http://localhost:3000/api/vnpay/return',
  vnp_IpAddr: '127.0.0.1',
  vnp_Locale: VnpLocale.VN,
  vnp_CreateDate: dateFormat(new Date()),
  vnp_ExpireDate: dateFormat(new Date(Date.now() + 15 * 60 * 1000)),
  vnp_BankCode: '' // hoặc VNPAYQR, NCB, ...
});

// Lưu txnRef + amount vào DB trước redirect
res.json({ success: true, paymentUrl });
```

#### bankCode phổ biến

| bankCode | Ý nghĩa |
|----------|---------|
| *(rỗng)* | Chọn phương thức trên cổng |
| `VNPAYQR` | QR VNPay |
| `NCB` | Ngân hàng NCB (sandbox hay dùng test) |
| `VIETCOMBANK` | Vietcombank |
| `VIETINBANK` | VietinBank |
| `AGRIBANK` | Agribank |

### 4.4 Xử lý Return URL vs IPN — sự khác biệt quan trọng

| | Return URL | IPN |
|---|------------|-----|
| Ai gọi | Browser user (GET redirect) | Server VNPay (GET) |
| Mục đích | Hiển thị trang cảm ơn | **Cập nhật đơn, xuất hóa đơn** |
| User đóng tab | Có thể miss | VNPay vẫn gọi IPN |
| Verify | `verifyReturnUrl` | `verifyIpnCall` |

> **⚠️ WARNING:** **Không** xử lý business logic (trừ kho, gửi email, unlock tài khoản) ở `returnUrl`. Chỉ làm ở IPN (hoặc sau khi IPN + query xác nhận).

```javascript
// return.js — CHỈ redirect UI
app.get('/api/vnpay/return', (req, res) => {
  const verify = vnpay.verifyReturnUrl(req.query);
  const status = verify.isSuccess ? 'success' : 'failed';
  res.redirect(`/vnpay-result.html?status=${status}&txnRef=${verify.vnp_TxnRef}`);
});
```

### 4.5 Verify IPN — các trường hợp lỗi

Lib trả object + constants response cho VNPay:

```javascript
const {
  IpnSuccess,
  IpnFailChecksum,
  IpnOrderNotFound,
  IpnInvalidAmount,
  InpOrderAlreadyConfirmed
} = require('vnpay');

app.get('/api/vnpay/ipn', (req, res) => {
  const verify = vnpay.verifyIpnCall(req.query);

  if (!verify.isVerified) {
    return res.status(200).json(IpnFailChecksum);
  }

  const order = getOrderFromDB(verify.vnp_TxnRef);
  if (!order) {
    return res.status(200).json(IpnOrderNotFound);
  }

  if (order.confirmed) {
    return res.status(200).json(InpOrderAlreadyConfirmed);
  }

  if (verify.vnp_Amount !== order.amount) {
    return res.status(200).json(IpnInvalidAmount);
  }

  if (verify.isSuccess) {
    markOrderPaid(verify.vnp_TxnRef);
    return res.status(200).json(IpnSuccess);
  }

  return res.status(200).json({ RspCode: '99', Message: 'Unknown' });
});
```

> Luôn trả **HTTP 200** + JSON `RspCode` — VNPay retry nếu không nhận được 200.

### 4.6 Query giao dịch (queryDr)

Khi IPN chậm / nghi ngờ:

```javascript
const result = await vnpay.queryDr({
  vnp_TxnRef: 'VNP_1234567890',
  vnp_TransactionDate: dateFormat(orderCreatedAt)
});
```

Route repo: `POST /api/vnpay/query`.

### 4.7 Hoàn tiền

```javascript
await vnpay.refund({
  vnp_TxnRef: 'VNP_xxx',
  vnp_Amount: 50000,
  vnp_TransactionType: '02',
  vnp_CreateBy: 'admin'
});
```

> **⚠️ NOTE:** Sandbox hoàn tiền **bị giới hạn**. Production cần liên hệ VNPay kích hoạt API refund.

### 4.8 Lấy danh sách ngân hàng (getBankList)

```javascript
const banks = await vnpay.getBankList();
// GET /api/vnpay/banks — populate dropdown frontend
```

### 4.9 Thẻ test sandbox VNPay

| Field | Giá trị |
|-------|---------|
| Ngân hàng | NCB |
| Số thẻ | `9704198526191432198` |
| Hết hạn | `07/15` |
| OTP | `123456` |
| Tên | NGUYEN VAN A |

### 4.10 Bảng mã lỗi vnp_ResponseCode

| Mã | Ý nghĩa |
|----|---------|
| 00 | Giao dịch thành công |
| 07 | Trừ tiền OK, nghi vấn gian lận |
| 09 | Chưa đăng ký Internet Banking |
| 10 | Sai OTP quá 3 lần |
| 11 | Hết hạn thanh toán |
| 12 | Thẻ bị khóa |
| 13 | Sai OTP |
| 24 | Khách hủy |
| 51 | Không đủ số dư |
| 65 | Vượt hạn mức |
| 75 | Ngân hàng bảo trì |
| 79 | Nhập sai mật khẩu quá số lần |
| 99 | Lỗi khác |

**✅ Checkpoint**
- [ ] Tạo payment URL, thanh toán thẻ test NCB
- [ ] IPN trả `RspCode: '00'` khi thành công
- [ ] Return URL chỉ hiển thị, không fulfill đơn
- [ ] Portal whitelist đúng return + IPN URL

---

## 5. Xử lý IPN chung — Best Practices

### Tại sao phải dùng ngrok khi dev local?

IPN/callback là **server-to-server**. `localhost` không reachable từ internet → MoMo/ZaloPay/VNPay không gọi được. ngrok tạo HTTPS tunnel tạm thời.

### Idempotency — xử lý IPN trùng lặp

Cổng thanh toán **retry** IPN nhiều lần. Dùng Set/DB flag:

```javascript
const confirmedTxns = new Set();

function markTxnConfirmed(txnRef) {
  if (confirmedTxns.has(txnRef)) return false; // đã xử lý
  confirmedTxns.add(txnRef);
  return true;
}
```

### Luôn trả HTTP 200 dù lỗi nghiệp vụ (VNPay)

Nếu trả 500, VNPay retry liên tục. Trả 200 + `RspCode` lỗi để gateway biết đã nhận.

### Log request/response

```javascript
console.log('[IPN]', new Date().toISOString(), req.query);
```

Lưu file log hoặc DB audit — debug dispute 3 tháng sau vẫn cần.

### Không expose secret ra client

| ❌ Sai | ✅ Đúng |
|--------|---------|
| Ký MAC ở React | Ký ở Express |
| `.env` trong bundle | Chỉ server đọc `dotenv` |
| Trả `secretKey` trong API | Chỉ trả `payUrl` / `order_url` |

**✅ Checkpoint**
- [ ] IPN handler idempotent
- [ ] Log đủ field, không log full secret
- [ ] ngrok URL cập nhật khi restart tunnel

---

## 6. Tích hợp vào một project duy nhất

Một checkout, nhiều cổng — pattern mình dùng trong repo này.

### Router chung

```
POST /api/payment/momo              → MoMo create
GET  /api/payment/momo/return
POST /api/payment/momo/notify

POST /api/zalopay/create            → ZaloPay gateway
POST /api/zalopay/qr/create
POST /api/zalopay/callback

POST /api/vnpay/create-payment-url
GET  /api/vnpay/return
GET  /api/vnpay/ipn
GET  /api/payment/vnpay-ipn         → alias cho Render/portal
```

### Pattern factory (gợi ý mở rộng)

```javascript
// services/paymentFactory.js
const gateways = {
  momo: require('./momoService'),
  zalopay: require('./zalopayService'),
  vnpay: require('./vnpayService')
};

function getGateway(name) {
  const gw = gateways[name];
  if (!gw) throw new Error('Gateway không hỗ trợ: ' + name);
  return gw;
}

module.exports = { getGateway };
```

```javascript
// Unified route
app.post('/api/payment/:gateway/create', async (req, res) => {
  try {
    const service = getGateway(req.params.gateway);
    const result = await service.createPayment(req.body);
    res.json({ success: true, ...result });
  } catch (err) {
    res.status(400).json({ success: false, message: err.message });
  }
});
```

### Frontend chọn cổng

```javascript
async function checkout(gateway, amount, orderInfo) {
  if (gateway === 'momo') {
    const { payUrl } = await api.post('/api/payment/momo', { amount, orderInfo });
    window.location.href = payUrl;
  } else if (gateway === 'zalopay') {
    const { data } = await api.post('/api/zalopay/create', { amount, description: orderInfo });
    window.location.href = data.order_url;
  } else if (gateway === 'vnpay') {
    const { paymentUrl } = await api.post('/api/vnpay/create-payment-url', { amount, orderInfo });
    window.location.href = paymentUrl;
  }
}
```

Demo UI: http://localhost:3000 (`public/index.html`).

**✅ Checkpoint**
- [ ] Một trang checkout gọi đúng API từng cổng
- [ ] Env tách biệt `MOMO_*`, `ZALOPAY_*`, `VNPAY_*`
- [ ] IPN mỗi cổng route riêng, logic cập nhật đơn chung (service layer)

---

## 7. Checklist trước khi lên production

- [ ] Đổi sang **live credentials** (MoMo production URL, ZaloPay prod keys, VNPay production host)
- [ ] **Whitelist IP server** tại VNPay merchant portal
- [ ] Cấu hình **IPN URL thật** (HTTPS domain, không ngrok)
- [ ] Return URL HTTPS khớp portal (không typo `http` vs `https`)
- [ ] Test **happy path** + error case (hủy, hết hạn, sai số tiền)
- [ ] **Retry logic** / idempotency cho IPN
- [ ] Lưu log giao dịch vào **DB** (txn id, amount, status, raw payload)
- [ ] Giám sát alert khi IPN fail checksum
- [ ] PCI: không lưu số thẻ — cổng xử lý hết

---

## 8. Tài nguyên tham khảo

### Docs chính thức

| Cổng | Link |
|------|------|
| MoMo | https://developers.momo.vn |
| ZaloPay | https://docs.zalopay.vn |
| VNPay Sandbox | https://sandbox.vnpayment.vn/devreg |
| VNPay JS SDK | https://vnpay.js.org |

### Repo mẫu DucDev

Clone project hiện tại:

```bash
git clone <your-repo-url>
cd payment-gateway-vn
npm install
cp .env.example .env
npm start
```

- Checkout: `/`
- Hướng dẫn (file này): `/docs/HUONG-DAN-TICH-HOP-THANH-TOAN-VN.md`
- VNPay tools: `/vnpay.html`

### Liên hệ / hỗ trợ

| Cổng | Kênh |
|------|------|
| MoMo | Partner Portal → ticket |
| ZaloPay | merchant@zalopay.vn |
| VNPay | hotline trên sandbox.vnpayment.vn |

---

*Tài liệu này đi kèm project `payment-gateway-vn` v1.0.0 — nếu thấy sai sót, PR welcome. Chúc bạn tích hợp smooth! — DucDev*
