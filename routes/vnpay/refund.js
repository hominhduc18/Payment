/**
 * POST /api/vnpay/refund — Hoàn tiền
 */

const express = require('express');
const { getVNPay, VnpTransactionType, dateFormat, getDateInGMT7 } = require('../../config/vnpay');
const { getClientIp } = require('../../utils/clientIp');

const router = express.Router();

router.post('/refund', async (req, res) => {
  try {
    const { txnRef, amount, transactionNo, transactionDate, createBy, refundType } =
      req.body;

    const parsedAmount = parseInt(amount, 10);
    if (!txnRef || !parsedAmount) {
      return res.status(400).json({
        success: false,
        message: 'Thiếu txnRef hoặc amount'
      });
    }

    const txDate = transactionDate ? new Date(transactionDate) : new Date();
    const vnpay = getVNPay();

    const vnp_TransactionType =
      refundType === 'partial'
        ? VnpTransactionType.PARTIAL_REFUND
        : VnpTransactionType.FULL_REFUND;

    console.log('\n========== [VNPay] Refund ==========');
    console.log('txnRef:', txnRef, '| amount:', parsedAmount);

    const result = await vnpay.refund({
      vnp_Amount: parsedAmount,
      vnp_CreateBy: createBy || 'admin',
      vnp_CreateDate: dateFormat(getDateInGMT7(new Date())),
      vnp_IpAddr: getClientIp(req),
      vnp_OrderInfo: 'Refund for ' + txnRef,
      vnp_RequestId: Date.now().toString(),
      vnp_TransactionDate: dateFormat(getDateInGMT7(txDate)),
      vnp_TransactionType,
      vnp_TxnRef: txnRef,
      vnp_TransactionNo: transactionNo || undefined
    });

    console.log('Kết quả:', JSON.stringify(result, null, 2));
    console.log('====================================\n');

    return res.json({ success: true, data: result });
  } catch (err) {
    console.error('[VNPay] refund:', err.message);
    return res.status(500).json({
      success: false,
      message: err.message + ' (sandbox có thể cần mở quyền refund)'
    });
  }
});

module.exports = router;
