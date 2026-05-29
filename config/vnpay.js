/**
 * Khởi tạo VNPay instance (thư viện vnpay)
 */

require('dotenv').config();

const {
  VNPay,
  ignoreLogger,
  ProductCode,
  VnpLocale,
  VnpTransactionType,
  HashAlgorithm,
  dateFormat,
  getDateInGMT7,
  IpnSuccess,
  IpnFailChecksum,
  IpnOrderNotFound,
  IpnInvalidAmount,
  InpOrderAlreadyConfirmed,
  IpnUnknownError
} = require('vnpay');

let vnpayInstance = null;

function getVNPay() {
  if (!vnpayInstance) {
    const secureSecret = process.env.VNPAY_SECURE_SECRET;
    if (!secureSecret) {
      throw new Error(
        'Thiếu VNPAY_SECURE_SECRET — lấy từ email đăng ký sandbox.vnpayment.vn'
      );
    }

    const host = process.env.VNPAY_HOST || 'https://sandbox.vnpayment.vn';
    const isSandbox = host.includes('sandbox');

    vnpayInstance = new VNPay({
      tmnCode: process.env.VNPAY_TMN_CODE || '2QXUI4B4',
      secureSecret,
      vnpayHost: host,
      queryDrAndRefundHost: host,
      testMode: process.env.VNPAY_TEST_MODE === 'true' || isSandbox,
      hashAlgorithm: HashAlgorithm.SHA512,
      enableLog: true,
      loggerFn: ignoreLogger,
      endpoints: {
        paymentEndpoint: 'paymentv2/vpcpay.html',
        queryDrRefundEndpoint: 'merchant_webapi/api/transaction',
        getBankListEndpoint: 'qrpayauth/api/merchant/get_bank_list'
      }
    });
  }
  return vnpayInstance;
}

function getAppUrl() {
  return (process.env.APP_URL || `http://localhost:${process.env.PORT || 3000}`).replace(
    /\/$/,
    ''
  );
}

/** Return URL gửi sang VNPay — phải khớp portal merchant */
function getReturnUrl() {
  if (process.env.VNPAY_RETURN_URL) {
    return process.env.VNPAY_RETURN_URL.replace(/\/$/, '');
  }
  return `${getAppUrl()}/api/vnpay/return`;
}

module.exports = {
  getVNPay,
  getAppUrl,
  getReturnUrl,
  ProductCode,
  VnpLocale,
  VnpTransactionType,
  dateFormat,
  getDateInGMT7,
  IpnSuccess,
  IpnFailChecksum,
  IpnOrderNotFound,
  IpnInvalidAmount,
  InpOrderAlreadyConfirmed,
  IpnUnknownError
};
