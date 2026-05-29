/**
 * POST /api/vnpay/query — Query trạng thái giao dịch (queryDr)
 */

const express = require('express');
const { getVNPay, dateFormat, getDateInGMT7 } = require('../../config/vnpay');
const { getClientIp } = require('../../utils/clientIp');

const router = express.Router();

router.post('/query', async (req, res) => {
  try {
    const { txnRef, transactionNo, transactionDate } = req.body;

    if (!txnRef) {
      return res.status(400).json({ success: false, message: 'Thiếu txnRef' });
    }

    const txDate = transactionDate ? new Date(transactionDate) : new Date();
    const vnpay = getVNPay();

    console.log('\n========== [VNPay] Query DR ==========');
    console.log('txnRef:', txnRef);

    const result = await vnpay.queryDr({
      vnp_RequestId: Date.now().toString(),
      vnp_IpAddr: getClientIp(req),
      vnp_TxnRef: txnRef,
      vnp_TransactionNo: transactionNo || undefined,
      vnp_OrderInfo: 'Query transaction',
      vnp_TransactionDate: dateFormat(getDateInGMT7(txDate)),
      vnp_CreateDate: dateFormat(getDateInGMT7(new Date()))
    });

    console.log('Kết quả:', JSON.stringify(result, null, 2));
    console.log('======================================\n');

    return res.json({ success: true, data: result });
  } catch (err) {
    console.error('[VNPay] query:', err.message);
    return res.status(500).json({ success: false, message: err.message });
  }
});

module.exports = router;
