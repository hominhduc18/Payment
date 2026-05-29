/**
 * Cấu hình ZaloPay sandbox + helper ký MAC HMAC-SHA256
 */

require('dotenv').config();
const crypto = require('crypto');

const config = {
  appId: parseInt(process.env.ZALOPAY_APP_ID || process.env.APP_ID, 10) || 2553,
  key1: process.env.ZALOPAY_KEY1 || process.env.KEY1,
  key2: process.env.ZALOPAY_KEY2 || process.env.KEY2,
  baseUrl: (process.env.ZALOPAY_BASE_URL || process.env.SANDBOX_BASE_URL || 'https://sb-openapi.zalopay.vn/v2').replace(/\/$/, ''),
  callbackUrl: process.env.ZALOPAY_CALLBACK_URL || process.env.CALLBACK_URL || '',
  redirectUrl: process.env.ZALOPAY_REDIRECT_URL || process.env.REDIRECT_URL || 'http://localhost:3000/api/zalopay/redirect',
  rsaPublicKey: process.env.ZALOPAY_RSA_PUBLIC_KEY || '',
  shopifyWebhookSecret: process.env.SHOPIFY_WEBHOOK_SECRET || ''
};

/**
 * Tạo chữ ký HMAC-SHA256 (ZaloPay dùng hex lowercase)
 * @param {string} key - KEY1 hoặc KEY2
 * @param {string} data - chuỗi mac_input
 */
function createHMAC(key, data) {
  return crypto.createHmac('sha256', key).update(data, 'utf8').digest('hex');
}

/**
 * Mã giao dịch merchant: yyMMdd_<6 số ngẫu nhiên>
 */
function generateTransId() {
  const now = new Date();
  const yy = String(now.getFullYear()).slice(-2);
  const MM = String(now.getMonth() + 1).padStart(2, '0');
  const dd = String(now.getDate()).padStart(2, '0');
  const random = String(Math.floor(Math.random() * 1000000)).padStart(6, '0');
  return `${yy}${MM}${dd}_${random}`;
}

/**
 * Mã hoàn tiền: yyMMdd_appId_xxxxxxxxxx
 */
function generateRefundId() {
  const now = new Date();
  const yy = String(now.getFullYear()).slice(-2);
  const MM = String(now.getMonth() + 1).padStart(2, '0');
  const dd = String(now.getDate()).padStart(2, '0');
  const suffix = String(Math.floor(Math.random() * 1e10)).padStart(10, '0');
  return `${yy}${MM}${dd}_${config.appId}_${suffix}`;
}

function buildMacInputCreate(order) {
  return (
    order.app_id + '|' +
    order.app_trans_id + '|' +
    order.app_user + '|' +
    order.amount + '|' +
    order.app_time + '|' +
    order.embed_data + '|' +
    order.item
  );
}

function validateConfig() {
  const missing = [];
  if (!config.key1) missing.push('ZALOPAY_KEY1');
  if (!config.key2) missing.push('ZALOPAY_KEY2');
  if (!config.appId) missing.push('ZALOPAY_APP_ID');
  if (missing.length) {
    throw new Error('Thiếu biến môi trường: ' + missing.join(', '));
  }
}

module.exports = {
  config,
  createHMAC,
  generateTransId,
  generateRefundId,
  buildMacInputCreate,
  validateConfig
};
