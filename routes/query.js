/**
 * Query trạng thái đơn hàng & hoàn tiền
 */

const express = require('express');
const { config, createHMAC, validateConfig } = require('../config/zalopay');
const { postZaloPay } = require('../services/zalopayApi');

const router = express.Router();

/**
 * POST /api/zalopay/query
 * Body: { app_trans_id }
 */
router.post('/', async (req, res) => {
  try {
    validateConfig();
    const { app_trans_id } = req.body;

    if (!app_trans_id) {
      return res.status(400).json({ success: false, message: 'Thiếu app_trans_id' });
    }

    const mac_input = config.appId + '|' + app_trans_id + '|' + config.key1;
    const params = {
      app_id: config.appId,
      app_trans_id,
      mac: createHMAC(config.key1, mac_input)
    };

    const result = await postZaloPay('/query', params, 'Query');

    const statusMap = {
      1: 'thanh_cong',
      2: 'that_bai',
      3: 'dang_xu_ly_hoac_chua_thanh_toan'
    };

    return res.json({
      success: true,
      data: result,
      status_label: statusMap[result.return_code] || 'unknown'
    });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

const refundQueryRouter = express.Router();

/**
 * POST /api/zalopay/query-refund
 * Body: { m_refund_id }
 */
refundQueryRouter.post('/', async (req, res) => {
  try {
    validateConfig();
    const { m_refund_id } = req.body;

    if (!m_refund_id) {
      return res.status(400).json({ success: false, message: 'Thiếu m_refund_id' });
    }

    const mac_input = config.appId + '|' + m_refund_id + '|' + config.key1;
    const params = {
      app_id: config.appId,
      m_refund_id,
      mac: createHMAC(config.key1, mac_input)
    };

    const result = await postZaloPay('/query_refund', params, 'QueryRefund');

    return res.json({ success: true, data: result });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

module.exports = router;
module.exports.refundQueryRouter = refundQueryRouter;
