/**
 * GET /api/vnpay/ipn — IPN server-to-server (business logic tại đây)
 */

const express = require('express');
const {
  getVNPay,
  IpnSuccess,
  IpnFailChecksum,
  IpnOrderNotFound,
  IpnInvalidAmount,
  InpOrderAlreadyConfirmed,
  IpnUnknownError
} = require('../../config/vnpay');
const orderStore = require('../../services/vnpayOrderStore');

const router = express.Router();

function handleVnpayIpn(req, res) {
  try {
    console.log('\n========== [VNPay] IPN ==========');
    console.log('Query:', req.query);

    const vnpay = getVNPay();
    const verify = vnpay.verifyIpnCall(req.query);

    if (!verify.isVerified) {
      console.warn('IPN: checksum không hợp lệ');
      return res.status(200).json(IpnFailChecksum);
    }

    const txnRef = verify.vnp_TxnRef || req.query.vnp_TxnRef;
    const order = orderStore.getOrder(txnRef);

    if (!order) {
      console.warn('IPN: không tìm thấy đơn', txnRef);
      return res.status(200).json(IpnOrderNotFound);
    }

    if (orderStore.isTxnConfirmed(txnRef)) {
      console.log('IPN: đơn đã xác nhận trước đó', txnRef);
      return res.status(200).json(InpOrderAlreadyConfirmed);
    }

    const paidAmount = verify.vnp_Amount;
    if (paidAmount !== order.amount) {
      console.warn('IPN: sai số tiền', paidAmount, 'vs', order.amount);
      return res.status(200).json(IpnInvalidAmount);
    }

    if (verify.isSuccess) {
      orderStore.updateOrder(txnRef, {
        status: 'paid',
        vnp_TransactionNo: verify.vnp_TransactionNo,
        vnp_PayDate: verify.vnp_PayDate,
        ipn_at: new Date().toISOString()
      });
      orderStore.markTxnConfirmed(txnRef);
      console.log('IPN: thanh toán thành công', txnRef);
      return res.status(200).json(IpnSuccess);
    }

    orderStore.updateOrder(txnRef, {
      status: 'failed',
      responseCode: verify.vnp_ResponseCode
    });
    console.log('IPN: thanh toán thất bại', txnRef, verify.vnp_ResponseCode);
    return res.status(200).json(IpnUnknownError);
  } catch (err) {
    console.error('[VNPay] IPN lỗi:', err.message);
    return res.status(200).json(IpnUnknownError);
  }
}

router.get('/ipn', handleVnpayIpn);

module.exports = router;
module.exports.handleVnpayIpn = handleVnpayIpn;
