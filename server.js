/**
 * Server thanh toán MoMo (sandbox)
 * Luồng: tạo đơn → payUrl → redirect → returnUrl + IPN notify
 */

require('dotenv').config();

const express = require('express');
const cors = require('cors');
const axios = require('axios');
const crypto = require('crypto');
const path = require('path');
const { v4: uuidv4 } = require('uuid');

const app = express();
const PORT = process.env.PORT || 3000;

app.set('trust proxy', true);

const MOMO_CREATE_URL = 'https://test-payment.momo.vn/v2/gateway/api/create';

// Lưu trạng thái đơn tạm trong RAM (không dùng DB)
const orderStore = new Map();

app.use(cors());
app.use(
  express.json({
    verify: (req, _res, buf) => {
      if (req.originalUrl && req.originalUrl.includes('/shopify/webhook')) {
        req.rawBody = buf.toString('utf8');
      }
    }
  })
);
app.use(express.urlencoded({ extended: true }));
app.use(express.static(path.join(__dirname, 'public')));
app.use('/docs', express.static(path.join(__dirname, 'docs')));

// --- ZaloPay v2 routes ---
const zaloGateway = require('./routes/gateway');
const zaloQr = require('./routes/qr');
const zaloQuickpay = require('./routes/quickpay');
const zaloCallback = require('./routes/callback');
const zaloRedirect = require('./routes/redirect');
const zaloQuery = require('./routes/query');
const zaloRefund = require('./routes/refund');

app.use('/api/zalopay', zaloGateway);
app.use('/api/zalopay/qr', zaloQr);
app.use('/api/zalopay/quickpay', zaloQuickpay);
app.use('/api/zalopay/callback', zaloCallback);
app.use('/api/zalopay/redirect', zaloRedirect);
app.use('/api/zalopay/query', zaloQuery);
app.use('/api/zalopay/query-refund', zaloQuery.refundQueryRouter);
app.use('/api/zalopay/refund', zaloRefund);

// --- VNPay routes ---
const vnpayIpn = require('./routes/vnpay/ipn');
const vnpayReturn = require('./routes/vnpay/return');
app.use('/api/vnpay', require('./routes/vnpay/payment'));
app.use('/api/vnpay', vnpayReturn);
app.use('/api/vnpay', vnpayIpn);
// Alias khớp cấu hình Render / portal VNPay
app.get('/api/payment/vnpay_ipn', vnpayIpn.handleVnpayIpn);
app.get('/api/payment/vnpay-ipn', vnpayIpn.handleVnpayIpn);
app.get('/api/payment/vnpay-return', vnpayReturn.handleVnpayReturn);
app.use('/api/vnpay', require('./routes/vnpay/query'));
app.use('/api/vnpay', require('./routes/vnpay/refund'));
app.use('/api/vnpay', require('./routes/vnpay/banks'));

/** Đọc cấu hình MoMo từ biến môi trường */
function getMomoConfig() {
  const partnerCode = process.env.MOMO_PARTNER_CODE;
  const accessKey = process.env.MOMO_ACCESS_KEY;
  const secretKey = process.env.MOMO_SECRET_KEY;
  const redirectUrl = process.env.MOMO_REDIRECT_URL;
  const ipnUrl = process.env.MOMO_NOTIFY_URL;

  const missing = [];
  if (!partnerCode) missing.push('MOMO_PARTNER_CODE');
  if (!accessKey) missing.push('MOMO_ACCESS_KEY');
  if (!secretKey) missing.push('MOMO_SECRET_KEY');
  if (!redirectUrl) missing.push('MOMO_REDIRECT_URL');
  if (!ipnUrl) missing.push('MOMO_NOTIFY_URL');

  if (missing.length) {
    throw new Error('Thiếu biến môi trường: ' + missing.join(', '));
  }

  return { partnerCode, accessKey, secretKey, redirectUrl, ipnUrl };
}

/**
 * Ký HMAC-SHA256 cho request tạo thanh toán
 * Format rawSignature theo tài liệu MoMo v2
 */
function signCreateRequest(params, secretKey) {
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

/** Xác minh chữ ký từ MoMo (return URL query hoặc IPN body) */
function signCallbackPayload(payload, secretKey) {
  const rawSignature =
    'accessKey=' + payload.accessKey +
    '&amount=' + payload.amount +
    '&extraData=' + (payload.extraData ?? '') +
    '&message=' + payload.message +
    '&orderId=' + payload.orderId +
    '&orderInfo=' + payload.orderInfo +
    '&orderType=' + payload.orderType +
    '&partnerCode=' + payload.partnerCode +
    '&payType=' + payload.payType +
    '&requestId=' + payload.requestId +
    '&responseTime=' + payload.responseTime +
    '&resultCode=' + payload.resultCode +
    '&transId=' + payload.transId;

  return crypto
    .createHmac('sha256', secretKey)
    .update(rawSignature)
    .digest('hex');
}

function verifyCallbackSignature(payload, secretKey) {
  const expected = signCallbackPayload(payload, secretKey);
  const received = payload.signature;
  if (!received) return false;
  try {
    return crypto.timingSafeEqual(
      Buffer.from(expected, 'hex'),
      Buffer.from(received, 'hex')
    );
  } catch {
    return expected === received;
  }
}

/** Cập nhật trạng thái đơn trong bộ nhớ */
function updateOrderStatus(orderId, data) {
  const existing = orderStore.get(orderId) || {};
  const updated = {
    ...existing,
    ...data,
    orderId,
    updatedAt: new Date().toISOString()
  };
  orderStore.set(orderId, updated);
  return updated;
}

/**
 * POST /api/payment/momo
 * Frontend gọi để tạo đơn → backend ký & gọi MoMo → trả payUrl
 */
app.post('/api/payment/momo', async (req, res) => {
  try {
    const { amount, orderInfo } = req.body;
    const parsedAmount = parseInt(amount, 10);

    if (!parsedAmount || parsedAmount < 1000) {
      return res.status(400).json({
        success: false,
        message: 'Số tiền không hợp lệ (tối thiểu 1.000 VND)'
      });
    }

    if (!orderInfo || String(orderInfo).trim().length === 0) {
      return res.status(400).json({
        success: false,
        message: 'Vui lòng nhập mô tả đơn hàng (orderInfo)'
      });
    }

    const config = getMomoConfig();
    const requestId = uuidv4();
    const orderId = 'MOMO_' + Date.now() + '_' + Math.floor(Math.random() * 10000);
    const extraData = '';
    const requestType = 'payWithMethod';
    const orderInfoStr = String(orderInfo).trim().slice(0, 255);

    const signParams = {
      accessKey: config.accessKey,
      amount: String(parsedAmount),
      extraData,
      ipnUrl: config.ipnUrl,
      orderId,
      orderInfo: orderInfoStr,
      partnerCode: config.partnerCode,
      redirectUrl: config.redirectUrl,
      requestId,
      requestType
    };

    const { rawSignature, signature } = signCreateRequest(signParams, config.secretKey);

    const momoBody = {
      partnerCode: config.partnerCode,
      partnerName: 'MoMo Payment Demo',
      storeId: 'MoMoStore',
      requestId,
      amount: parsedAmount,
      orderId,
      orderInfo: orderInfoStr,
      redirectUrl: config.redirectUrl,
      ipnUrl: config.ipnUrl,
      lang: 'vi',
      requestType,
      autoCapture: true,
      extraData,
      signature
    };

    console.log('\n========== [MoMo] Tạo thanh toán ==========');
    console.log('orderId:', orderId);
    console.log('requestId:', requestId);
    console.log('amount (VND):', parsedAmount);
    console.log('rawSignature:', rawSignature);
    console.log('Request body gửi MoMo:', JSON.stringify(momoBody, null, 2));

    orderStore.set(orderId, {
      orderId,
      requestId,
      amount: parsedAmount,
      orderInfo: orderInfoStr,
      status: 'pending',
      createdAt: new Date().toISOString()
    });

    const momoResponse = await axios.post(MOMO_CREATE_URL, momoBody, {
      headers: { 'Content-Type': 'application/json' },
      timeout: 30000
    });

    console.log('Response từ MoMo:', JSON.stringify(momoResponse.data, null, 2));
    console.log('============================================\n');

    const data = momoResponse.data;

    if (data.resultCode !== 0) {
      updateOrderStatus(orderId, {
        status: 'failed',
        momoResultCode: data.resultCode,
        momoMessage: data.message
      });
      return res.status(502).json({
        success: false,
        message: data.message || 'MoMo từ chối tạo giao dịch',
        resultCode: data.resultCode
      });
    }

    if (!data.payUrl) {
      return res.status(502).json({
        success: false,
        message: 'MoMo không trả về payUrl'
      });
    }

    updateOrderStatus(orderId, {
      status: 'created',
      payUrl: data.payUrl
    });

    return res.json({
      success: true,
      payUrl: data.payUrl,
      orderId,
      requestId,
      deeplink: data.deeplink,
      qrCodeUrl: data.qrCodeUrl
    });
  } catch (err) {
    console.error('[MoMo] Lỗi tạo thanh toán:', err.response?.data || err.message);
    const message =
      err.response?.data?.message ||
      err.message ||
      'Không thể tạo yêu cầu thanh toán';
    return res.status(500).json({ success: false, message });
  }
});

/**
 * GET /api/payment/momo/return
 * MoMo redirect browser về đây (tùy chọn)
 */
app.get('/api/payment/momo/return', (req, res) => {
  try {
    const config = getMomoConfig();
    const payload = { ...req.query, accessKey: config.accessKey };

    console.log('\n========== [MoMo] Return URL ==========');
    console.log('Query params:', JSON.stringify(req.query, null, 2));

    const valid = verifyCallbackSignature(payload, config.secretKey);
    if (!valid) {
      console.warn('Chữ ký return URL không hợp lệ');
      return res.redirect(
        '/result.html?resultCode=-1&message=' +
          encodeURIComponent('Chữ ký không hợp lệ')
      );
    }

    const resultCode = parseInt(payload.resultCode, 10);
    const status = resultCode === 0 ? 'paid' : 'failed';

    updateOrderStatus(payload.orderId, {
      status,
      resultCode,
      message: payload.message,
      transId: payload.transId,
      payType: payload.payType,
      source: 'return'
    });

    console.log('Đơn', payload.orderId, '→', status);
    console.log('========================================\n');

    const qs = new URLSearchParams(req.query).toString();
    return res.redirect('/result.html?' + qs);
  } catch (err) {
    console.error('[MoMo] Lỗi return:', err.message);
    return res.redirect(
      '/result.html?resultCode=-1&message=' + encodeURIComponent(err.message)
    );
  }
});

/**
 * POST /api/payment/momo/notify
 * IPN webhook server-to-server từ MoMo
 */
app.post('/api/payment/momo/notify', (req, res) => {
  try {
    const config = getMomoConfig();
    const body = req.body;

    console.log('\n========== [MoMo] IPN Notify ==========');
    console.log('Body:', JSON.stringify(body, null, 2));

    const payload = { ...body, accessKey: config.accessKey };
    const valid = verifyCallbackSignature(payload, config.secretKey);

    if (!valid) {
      console.warn('IPN: chữ ký không hợp lệ');
      return res.status(400).json({
        resultCode: 97,
        message: 'Invalid signature'
      });
    }

    const resultCode = parseInt(body.resultCode, 10);
    const status = resultCode === 0 ? 'paid' : 'failed';

    updateOrderStatus(body.orderId, {
      status,
      resultCode,
      message: body.message,
      transId: body.transId,
      payType: body.payType,
      source: 'ipn'
    });

    console.log('IPN xác nhận đơn', body.orderId, '→', status);
    console.log('========================================\n');

    return res.status(200).json({
      resultCode: 0,
      message: 'Success'
    });
  } catch (err) {
    console.error('[MoMo] Lỗi IPN:', err.message);
    return res.status(500).json({
      resultCode: 99,
      message: err.message
    });
  }
});

app.get('/api/payment/momo/order/:orderId', (req, res) => {
  const order = orderStore.get(req.params.orderId);
  if (!order) {
    return res.status(404).json({ success: false, message: 'Không tìm thấy đơn' });
  }
  return res.json({ success: true, order });
});

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, services: ['momo', 'zalopay', 'vnpay'] });
});

app.listen(PORT, () => {
  console.log('Payment Server: http://localhost:' + PORT);
  console.log('Frontend: http://localhost:' + PORT);
  console.log('MoMo IPN:', process.env.MOMO_NOTIFY_URL || '(chưa cấu hình)');
  console.log('ZaloPay Callback:', process.env.ZALOPAY_CALLBACK_URL || '(chưa cấu hình)');
  console.log('VNPay IPN:', process.env.APP_URL ? process.env.APP_URL + '/api/vnpay/ipn' : '(cấu hình APP_URL + sandbox portal)');
}).on('error', (err) => {
  if (err.code === 'EADDRINUSE') {
    console.error('\nPort ' + PORT + ' đang được dùng bởi process khác.');
    console.error('Cách xử lý:');
    console.error('  1) Tìm PID:  netstat -ano | findstr :' + PORT);
    console.error('  2) Tắt:      taskkill /PID <pid> /F');
    console.error('  Hoặc đổi PORT trong file .env\n');
  } else {
    console.error(err);
  }
  process.exit(1);
});
