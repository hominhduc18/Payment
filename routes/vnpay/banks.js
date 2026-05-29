/**
 * GET /api/vnpay/banks — Danh sách ngân hàng hỗ trợ
 */

const express = require('express');
const { getVNPay } = require('../../config/vnpay');

const router = express.Router();

router.get('/banks', async (_req, res) => {
  try {
    const vnpay = getVNPay();
    const banks = await vnpay.getBankList();
    return res.json({ success: true, data: banks });
  } catch (err) {
    console.error('[VNPay] banks:', err.message);
    return res.status(500).json({ success: false, message: err.message });
  }
});

module.exports = router;
