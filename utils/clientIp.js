/**
 * Lấy IP client cho VNPay (bắt buộc vnp_IpAddr)
 */

function getClientIp(req) {
  const forwarded = req.headers['x-forwarded-for'];
  if (forwarded) {
    return String(forwarded).split(',')[0].trim();
  }
  const ip = req.socket?.remoteAddress || req.connection?.remoteAddress || '127.0.0.1';
  return ip.replace(/^::ffff:/, '');
}

module.exports = { getClientIp };
