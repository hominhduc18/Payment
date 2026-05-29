/**
 * Cổng ZaloPay + App to App + Mobile Web + Web in App + Shopify
 */

const express = require('express');
const crypto = require('crypto');
const { createZaloPayOrder } = require('../services/createOrder');
const orderStore = require('../services/orderStore');
const { config } = require('../config/zalopay');

const router = express.Router();

/**
 * POST /api/zalopay/create — Cổng ZaloPay (Web Gateway / redirect)
 * Body: { amount, description, bankCode, integrationType? }
 */
router.post('/create', async (req, res) => {
  try {
    const { amount, description, bankCode, integrationType } = req.body;
    const result = await createZaloPayOrder({
      amount,
      description,
      bankCode: bankCode ?? '',
      integrationType: integrationType || 'gateway'
    });

    if (result.return_code !== 1) {
      return res.status(502).json({
        success: false,
        message: result.return_message || 'ZaloPay từ chối tạo đơn',
        data: result
      });
    }

    return res.json({ success: true, data: result });
  } catch (err) {
    console.error('[Gateway] create:', err.message);
    return res.status(500).json({ success: false, message: err.message });
  }
});

/** POST /api/zalopay/app-to-app — Deeplink mở app ZaloPay */
router.post('/app-to-app', async (req, res) => {
  try {
    const result = await createZaloPayOrder({
      ...req.body,
      integrationType: 'app_to_app'
    });
    return res.json({ success: result.return_code === 1, data: result });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

/** POST /api/zalopay/mobile-web — Mobile Web to App */
router.post('/mobile-web', async (req, res) => {
  try {
    const result = await createZaloPayOrder({
      ...req.body,
      integrationType: 'mobile_web'
    });
    return res.json({ success: result.return_code === 1, data: result });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

/** POST /api/zalopay/web-in-app — WebView trong Zalo */
router.post('/web-in-app', async (req, res) => {
  try {
    const result = await createZaloPayOrder({
      ...req.body,
      integrationType: 'web_in_app'
    });
    return res.json({ success: result.return_code === 1, data: result });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

/**
 * POST /api/zalopay/shopify/webhook — Shopify gửi webhook khi có đơn
 * Demo: nhận JSON đơn Shopify → tạo ZaloPay → trả payment_url
 */
router.post('/shopify/webhook', async (req, res) => {
  try {
    const secret = req.headers['x-shopify-hmac-sha256'];
    const rawBody = req.rawBody;

    if (config.shopifyWebhookSecret && config.shopifyWebhookSecret !== 'demo-secret' && rawBody && secret) {
      const hash = crypto
        .createHmac('sha256', config.shopifyWebhookSecret)
        .update(rawBody, 'utf8')
        .digest('base64');
      if (hash !== secret) {
        return res.status(401).json({ success: false, message: 'Shopify HMAC không hợp lệ' });
      }
    }

    const shopifyOrder = req.body;
    const amount = parseInt(
      shopifyOrder.total_price || shopifyOrder.amount || req.body.amount,
      10
    );
    const orderId = shopifyOrder.id || shopifyOrder.order_id || 'shopify_' + Date.now();
    const description = `Shopify #${orderId}`;

    const result = await createZaloPayOrder({
      amount,
      description,
      integrationType: 'shopify',
      extra: { shopifyOrderId: String(orderId) }
    });

    orderStore.updateOrder(result.app_trans_id, {
      shopify_order_id: orderId,
      source: 'shopify_webhook'
    });

    return res.status(200).json({
      success: result.return_code === 1,
      payment_url: result.order_url,
      qr_code: result.qr_code,
      app_trans_id: result.app_trans_id,
      data: result
    });
  } catch (err) {
    console.error('[Shopify]', err.message);
    return res.status(500).json({ success: false, message: err.message });
  }
});

router.get('/orders', (_req, res) => {
  res.json({ success: true, orders: require('../services/orderStore').listOrders() });
});

module.exports = router;
