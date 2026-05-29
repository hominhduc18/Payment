/**
 * Redirect URL — ZaloPay redirect browser sau khi user thanh toán trên cổng
 */

const express = require('express');
const { config, createHMAC } = require('../config/zalopay');
const orderStore = require('../services/orderStore');

const router = express.Router();

/**
 * GET /api/zalopay/redirect
 * Query: appid, apptransid, pmcid, bankcode, amount, discountamount, status, checksum
 */
router.get('/', (req, res) => {
  try {
    const {
      appid,
      apptransid,
      pmcid,
      bankcode,
      amount,
      discountamount,
      status
    } = req.query;

    const checksum = req.query.checksum;

    console.log('\n========== [ZaloPay] REDIRECT ==========');
    console.log('Query:', req.query);

    const macInput =
      appid + '|' + apptransid + '|' + pmcid + '|' + bankcode + '|' +
      amount + '|' + discountamount + '|' + status;

    const expected = createHMAC(config.key1, macInput);
    const valid = checksum === expected;

    if (!valid) {
      console.warn('Checksum redirect không hợp lệ');
    } else {
      orderStore.updateOrder(apptransid, {
        redirect_status: status,
        redirect_at: new Date().toISOString()
      });
    }

    const qs = new URLSearchParams({
      apptransid: apptransid || '',
      status: status || '',
      amount: amount || '',
      valid: valid ? '1' : '0',
      message: status === '1' ? 'Thanh toán thành công' : 'Thanh toán chưa hoàn tất hoặc thất bại'
    }).toString();

    return res.redirect('/result.html?' + qs);
  } catch (err) {
    console.error('[Redirect]', err.message);
    return res.redirect('/result.html?status=0&message=' + encodeURIComponent(err.message));
  }
});

module.exports = router;
