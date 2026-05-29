/**
 * QuickPay (POS) — quét payment_code từ app ZaloPay của khách
 */

const express = require('express');
const NodeRSA = require('node-rsa');
const {
  config,
  createHMAC,
  generateTransId,
  buildMacInputCreate,
  validateConfig
} = require('../config/zalopay');
const { postZaloPay } = require('../services/zalopayApi');
const orderStore = require('../services/orderStore');
const { buildItem } = require('../services/createOrder');

const router = express.Router();

/**
 * Mã hóa payment_code bằng RSA public key (PKCS1)
 */
function encryptPaymentCode(paymentCode) {
  if (!config.rsaPublicKey || !config.rsaPublicKey.trim()) {
    throw new Error(
      'Chưa cấu hình ZALOPAY_RSA_PUBLIC_KEY. Tải public key tại sbmc.zalopay.vn → QuickPay'
    );
  }

  let pem = config.rsaPublicKey.trim();
  if (!pem.includes('BEGIN')) {
    pem = `-----BEGIN PUBLIC KEY-----\n${pem}\n-----END PUBLIC KEY-----`;
  }

  const key = new NodeRSA(pem, 'pkcs8-public', { encryptionScheme: 'pkcs1' });
  return key.encrypt(paymentCode, 'base64');
}

/**
 * POST /api/zalopay/quickpay
 * Body: { payment_code, amount, description }
 */
router.post('/', async (req, res) => {
  try {
    validateConfig();

    const { payment_code, amount, description } = req.body;
    const parsedAmount = parseInt(amount, 10);

    if (!payment_code) {
      return res.status(400).json({ success: false, message: 'Thiếu payment_code (quét từ app ZaloPay)' });
    }
    if (!parsedAmount || parsedAmount < 1000) {
      return res.status(400).json({ success: false, message: 'Số tiền không hợp lệ' });
    }

    const paymentCodeEncrypted = encryptPaymentCode(String(payment_code).trim());
    const app_trans_id = generateTransId();
    const app_time = Date.now();
    const app_user = 'pos_user';
    const embed_data = '{}';
    const item = buildItem(parsedAmount, description || 'QuickPay POS');
    const desc = (description || 'QuickPay').slice(0, 256);

    const baseOrder = {
      app_id: config.appId,
      app_trans_id,
      app_user,
      app_time,
      amount: parsedAmount,
      item,
      embed_data,
      description: desc,
      payment_code: paymentCodeEncrypted
    };

    // MAC QuickPay: thêm payment_code (đã mã hóa) vào cuối chuỗi
    const mac_input =
      buildMacInputCreate(baseOrder) + '|' + paymentCodeEncrypted;

    const payload = {
      ...baseOrder,
      mac: createHMAC(config.key1, mac_input)
    };

    const result = await postZaloPay('/quick_pay', payload, 'QuickPay');

    orderStore.saveOrder(app_trans_id, {
      amount: parsedAmount,
      integration_type: 'quickpay',
      status: result.return_code === 1 ? 'paid' : 'quickpay_failed',
      zp_trans_id: result.zp_trans_id,
      zp_response: result
    });

    return res.json({
      success: result.return_code === 1,
      data: result,
      app_trans_id
    });
  } catch (err) {
    console.error('[QuickPay]', err.message);
    const status = err.message.includes('RSA') ? 400 : 500;
    return res.status(status).json({ success: false, message: err.message });
  }
});

module.exports = router;
