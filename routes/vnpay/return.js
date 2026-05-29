/**
 * GET /api/vnpay/return — Redirect từ VNPay (KHÔNG xử lý business logic)
 * GET /api/vnpay/result — Trang kết quả (frontend redirect target)
 */

const express = require('express');
const { getVNPay } = require('../../config/vnpay');

const router = express.Router();

function handleVnpayReturn(req, res) {
  try {
    console.log('\n========== [VNPay] Return URL ==========');
    console.log('Query:', req.query);

    const vnpay = getVNPay();
    const verify = vnpay.verifyReturnUrl(req.query);

    const status =
      verify.isVerified && verify.isSuccess ? 'success' : 'fail';

    const qs = new URLSearchParams({
      status,
      txnRef: verify.vnp_TxnRef || req.query.vnp_TxnRef || '',
      amount: String(verify.vnp_Amount ?? ''),
      responseCode: verify.vnp_ResponseCode || req.query.vnp_ResponseCode || '',
      bankCode: verify.vnp_BankCode || req.query.vnp_BankCode || '',
      payDate: verify.vnp_PayDate || req.query.vnp_PayDate || '',
      verified: verify.isVerified ? '1' : '0',
      message: encodeURIComponent(verify.message || '')
    }).toString();

    console.log('Redirect result →', status);
    console.log('========================================\n');

    return res.redirect('/vnpay-result.html?' + qs);
  } catch (err) {
    console.error('[VNPay] return:', err.message);
    return res.redirect(
      '/vnpay-result.html?status=fail&message=' + encodeURIComponent(err.message)
    );
  }
}

router.get('/return', handleVnpayReturn);

/** Alias — redirect tới trang kết quả (nếu cần link trực tiếp) */
router.get('/result', (req, res) => {
  const qs = new URLSearchParams(req.query).toString();
  return res.redirect('/vnpay-result.html?' + qs);
});

module.exports = router;
module.exports.handleVnpayReturn = handleVnpayReturn;
