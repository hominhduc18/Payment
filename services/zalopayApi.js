/**
 * Gọi API ZaloPay (form-urlencoded) + log request/response
 */

const axios = require('axios');
const { config } = require('../config/zalopay');

/**
 * POST tới endpoint ZaloPay (/create, /query, ...)
 */
async function postZaloPay(path, params, label = 'ZaloPay') {
  const url = path.startsWith('http') ? path : `${config.baseUrl}${path.startsWith('/') ? path : '/' + path}`;

  const body = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => {
    if (v !== undefined && v !== null) {
      body.append(k, String(v));
    }
  });

  console.log(`\n========== [${label}] REQUEST ==========`);
  console.log('URL:', url);
  console.log('Params:', Object.fromEntries(body.entries()));

  try {
    const response = await axios.post(url, body.toString(), {
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      timeout: 30000
    });

    console.log(`[${label}] RESPONSE:`, JSON.stringify(response.data, null, 2));
    console.log('==========================================\n');

    return response.data;
  } catch (err) {
    const errData = err.response?.data || err.message;
    console.error(`[${label}] ERROR:`, errData);
    console.log('==========================================\n');
    throw err;
  }
}

module.exports = { postZaloPay };
