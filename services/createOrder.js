/**
 * Logic tạo đơn hàng ZaloPay — dùng chung cho mọi mô hình tích hợp
 */

const { config, createHMAC, generateTransId, buildMacInputCreate, validateConfig } = require('../config/zalopay');
const { postZaloPay } = require('./zalopayApi');
const orderStore = require('./orderStore');

function buildItem(amount, description) {
  return JSON.stringify([
    {
      itemid: 'item_1',
      itemname: description || 'San pham',
      itemprice: amount,
      itemquantity: 1
    }
  ]);
}

/**
 * Tùy loại tích hợp → bank_code + embed_data khác nhau
 */
function resolveIntegrationOptions(integrationType, extra = {}) {
  const redirect = extra.redirecturl || config.redirectUrl;

  switch (integrationType) {
    case 'qr':
    case 'static_qr':
      return {
        bank_code: '',
        embed_data: JSON.stringify({
          preferred_payment_method: ['vietqr'],
          redirecturl: redirect,
          columninfo: extra.columninfo || JSON.stringify({ store_name: 'Quầy thanh toán' }),
          promotioninfo: '',
          merchantinfo: integrationType === 'static_qr' ? 'static_qr_counter' : 'vietqr_payment'
        })
      };

    case 'app_to_app':
      return {
        bank_code: 'zalopayapp',
        embed_data: JSON.stringify({ redirecturl: redirect, promotioninfo: '', merchantinfo: 'app_to_app' })
      };

    case 'mobile_web':
      // Mobile Web → App: bắt buộc bank_code zalopayapp
      return {
        bank_code: 'zalopayapp',
        embed_data: JSON.stringify({ redirecturl: redirect, promotioninfo: '', merchantinfo: 'mobile_web_to_app' })
      };

    case 'web_in_app':
      return {
        bank_code: 'zalopayapp',
        embed_data: JSON.stringify({
          redirecturl: redirect,
          promotioninfo: '',
          merchantinfo: 'web_in_zalo_webview',
          zalopay_type: 'webview'
        })
      };

    case 'shopify':
      return {
        bank_code: extra.bankCode || '',
        embed_data: JSON.stringify({
          redirecturl: redirect,
          merchantinfo: JSON.stringify({ source: 'shopify', order_id: extra.shopifyOrderId || '' })
        })
      };

    case 'gateway':
    default:
      return {
        bank_code: extra.bankCode !== undefined ? extra.bankCode : '',
        embed_data: JSON.stringify({
          redirecturl: redirect,
          promotioninfo: '',
          merchantinfo: extra.merchantinfo || 'gateway'
        })
      };
  }
}

/**
 * Tạo đơn và gọi POST /v2/create
 */
async function createZaloPayOrder({ amount, description, bankCode, integrationType = 'gateway', appUser, extra = {} }) {
  validateConfig();

  const parsedAmount = parseInt(amount, 10);
  if (!parsedAmount || parsedAmount < 1000) {
    throw new Error('Số tiền không hợp lệ (tối thiểu 1.000 VND)');
  }

  const desc = (description || 'Thanh toan ZaloPay').slice(0, 256);
  const app_trans_id = generateTransId();
  const app_time = Date.now();
  const app_user = appUser || 'demo_user';

  const integration = resolveIntegrationOptions(integrationType, {
    bankCode: bankCode !== undefined ? bankCode : undefined,
    redirecturl: extra.redirecturl,
    columninfo: extra.columninfo,
    shopifyOrderId: extra.shopifyOrderId
  });

  const finalBankCode = bankCode !== undefined && bankCode !== null && integrationType === 'gateway'
    ? bankCode
    : integration.bank_code;

  const embed_data = integration.embed_data;
  const item = buildItem(parsedAmount, desc);

  const orderPayload = {
    app_id: config.appId,
    app_trans_id,
    app_user,
    app_time,
    amount: parsedAmount,
    item,
    embed_data,
    description: desc,
    bank_code: finalBankCode,
    callback_url: config.callbackUrl || undefined
  };

  const mac_input = buildMacInputCreate(orderPayload);
  orderPayload.mac = createHMAC(config.key1, mac_input);

  const zpResponse = await postZaloPay('/create', orderPayload, `Create/${integrationType}`);

  orderStore.saveOrder(app_trans_id, {
    amount: parsedAmount,
    description: desc,
    bank_code: finalBankCode,
    integration_type: integrationType,
    status: zpResponse.return_code === 1 ? 'created' : 'create_failed',
    zp_response: zpResponse,
    mac_input
  });

  const deeplink = zpResponse.zp_trans_token
    ? `zalopay://app?zp_trans_token=${encodeURIComponent(zpResponse.zp_trans_token)}`
    : null;

  return {
    ...zpResponse,
    app_trans_id,
    app_time,
    mac_input,
    integration_type: integrationType,
    deeplink,
    mobile_web_url: zpResponse.order_url,
    web_in_app_hint: 'Mở order_url trong WebView Zalo / Mini App',
    static_qr_payload: zpResponse.qr_code || null
  };
}

module.exports = {
  createZaloPayOrder,
  buildItem,
  resolveIntegrationOptions
};
