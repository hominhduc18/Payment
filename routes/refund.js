/**
 * Hoàn tiền giao dịch ZaloPay
 */

const express = require('express');
const { config, createHMAC, generateRefundId, validateConfig } = require('../config/zalopay');
const { postZaloPay } = require('../services/zalopayApi');
const orderStore = require('../services/orderStore');

const router = express.Router();

/**
 * POST /api/zalopay/refund
 * Body: { zp_trans_id, amount, description }
 */
router.post('/', async (req, res) => {
  try {
    validateConfig();

    const { zp_trans_id, amount, description } = req.body;
    const parsedAmount = parseInt(amount, 10);

    if (!zp_trans_id) {
      return res.status(400).json({ success: false, message: 'Thiếu zp_trans_id' });
    }
    if (!parsedAmount || parsedAmount < 1) {
      return res.status(400).json({ success: false, message: 'Số tiền hoàn không hợp lệ' });
    }

    const m_refund_id = generateRefundId();
    const timestamp = Date.now();
    const desc = (description || 'Hoan tien').slice(0, 100);

    const mac_input =
      config.appId + '|' + zp_trans_id + '|' + parsedAmount + '|' + desc + '|' + timestamp;

    const params = {
      app_id: config.appId,
      m_refund_id,
      zp_trans_id,
      amount: parsedAmount,
      timestamp,
      description: desc,
      mac: createHMAC(config.key1, mac_input)
    };

    const result = await postZaloPay('/refund', params, 'Refund');

    orderStore.saveRefund(m_refund_id, {
      zp_trans_id,
      amount: parsedAmount,
      status: result.return_code,
      zp_response: result
    });

    return res.json({
      success: result.return_code === 1,
      data: result,
      m_refund_id
    });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

module.exports = router;
