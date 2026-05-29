/**
 * POST /api/vnpay/create-payment-url — Tạo URL thanh toán VNPay
 */

const express = require('express');
const { getVNPay, getReturnUrl, ProductCode, VnpLocale } = require('../../config/vnpay');
const orderStore = require('../../services/vnpayOrderStore');
const { getClientIp } = require('../../utils/clientIp');

const router = express.Router();

router.post('/create-payment-url', async (req, res) => {
  try {
    const { amount, orderInfo, bankCode, locale } = req.body;
    const parsedAmount = parseInt(amount, 10);

    if (!parsedAmount || parsedAmount < 1000) {
      return res.status(400).json({
        success: false,
        message: 'Số tiền không hợp lệ (tối thiểu 1.000 VND)'
      });
    }

    if (!orderInfo || !String(orderInfo).trim()) {
      return res.status(400).json({ success: false, message: 'Thiếu mô tả đơn hàng' });
    }

    const vnpay = getVNPay();
    const txnRef = 'ORDER_' + Date.now();
    const ipAddr = getClientIp(req);

    console.log('\n========== [VNPay] Tạo payment URL ==========');
    console.log('TxnRef:', txnRef, '| Amount:', parsedAmount, '| IP:', ipAddr);

    const paymentUrl = vnpay.buildPaymentUrl({
      vnp_Amount: parsedAmount,
      vnp_IpAddr: ipAddr,
      vnp_ReturnUrl: getReturnUrl(),
      vnp_TxnRef: txnRef,
      vnp_OrderInfo: String(orderInfo).trim().slice(0, 255),
      vnp_OrderType: ProductCode.Other,
      vnp_Locale: locale === 'en' ? VnpLocale.EN : VnpLocale.VN,
      vnp_BankCode: bankCode || ''
    });

    orderStore.saveOrder(txnRef, {
      amount: parsedAmount,
      orderInfo: String(orderInfo).trim(),
      bankCode: bankCode || '',
      status: 'pending',
      ipAddr
    });

    console.log('paymentUrl:', paymentUrl);
    console.log('=============================================\n');

    return res.json({
      success: true,
      paymentUrl,
      txnRef
    });
  } catch (err) {
    console.error('[VNPay] create-payment-url:', err.message);
    return res.status(500).json({ success: false, message: err.message });
  }
});

module.exports = router;
