/**
 * Callback IPN — ZaloPay gọi server-to-server khi thanh toán thành công
 */

const express = require('express');
const { config, createHMAC } = require('../config/zalopay');
const orderStore = require('../services/orderStore');

const router = express.Router();

/**
 * POST /api/zalopay/callback
 * Body: { data: "<json string>", mac: "..." }
 * QUAN TRỌNG: Luôn trả HTTP 200
 */
router.post('/', (req, res) => {
  const result = { return_code: -1, return_message: 'mac not equal' };

  try {
    const { data, mac } = req.body;

    console.log('\n========== [ZaloPay] CALLBACK IPN ==========');
    console.log('data:', data);
    console.log('mac:', mac);

    if (!data || !mac) {
      result.return_message = 'missing data or mac';
      console.warn(result.return_message);
      return res.status(200).json(result);
    }

    const expectedMac = createHMAC(config.key2, data);

    if (expectedMac !== mac) {
      console.warn('MAC không khớp. expected:', expectedMac);
      return res.status(200).json(result);
    }

    const parsed = typeof data === 'string' ? JSON.parse(data) : data;
    const appTransId = parsed.app_trans_id;

    orderStore.updateOrder(appTransId, {
      status: 'paid',
      zp_trans_id: parsed.zp_trans_id,
      callback_data: parsed,
      callback_at: new Date().toISOString()
    });

    console.log('Đơn', appTransId, '→ paid, zp_trans_id:', parsed.zp_trans_id);
    console.log('============================================\n');

    return res.status(200).json({
      return_code: 1,
      return_message: 'success'
    });
  } catch (err) {
    console.error('[Callback] lỗi:', err.message);
    return res.status(200).json({
      return_code: 0,
      return_message: err.message
    });
  }
});

module.exports = router;
