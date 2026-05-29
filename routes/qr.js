/**
 * Thanh toán QR (NAPAS VietQR) + QR tĩnh tại quầy
 */

const express = require('express');
const { createZaloPayOrder } = require('../services/createOrder');

const router = express.Router();

/**
 * POST /api/zalopay/qr/create — VietQR / ZaloPay QR đa năng
 */
router.post('/create', async (req, res) => {
  try {
    const { amount, description } = req.body;
    const result = await createZaloPayOrder({
      amount,
      description,
      integrationType: 'qr'
    });

    return res.json({
      success: result.return_code === 1,
      data: result,
      qr_code: result.qr_code,
      hint: 'Dùng qr_code để render VietQR (NAPAS) trên màn hình merchant'
    });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

/**
 * POST /api/zalopay/static-qr/create — QR tính tại quầy (Static QR flow)
 * Mỗi giao dịch vẫn cần app_trans_id riêng; QR hiển thị tại quầy
 */
router.post('/static-qr/create', async (req, res) => {
  try {
    const { amount, description, storeName } = req.body;
    const result = await createZaloPayOrder({
      amount,
      description,
      integrationType: 'static_qr',
      extra: {
        columninfo: JSON.stringify({ store_name: storeName || 'Cua hang demo' })
      }
    });

    return res.json({
      success: result.return_code === 1,
      data: result,
      qr_code: result.qr_code,
      static_qr_note: 'In/ghi QR tại quầy; khách quét bằng app ngân hàng hoặc ZaloPay'
    });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

module.exports = router;
