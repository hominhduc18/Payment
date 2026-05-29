/**
 * Lưu trạng thái đơn hàng trong RAM (demo — không dùng DB)
 */

const orders = new Map();
const refunds = new Map();

function saveOrder(appTransId, data) {
  const record = {
    app_trans_id: appTransId,
    ...data,
    updated_at: new Date().toISOString()
  };
  orders.set(appTransId, record);
  return record;
}

function getOrder(appTransId) {
  return orders.get(appTransId);
}

function updateOrder(appTransId, patch) {
  const existing = orders.get(appTransId) || { app_trans_id: appTransId };
  return saveOrder(appTransId, { ...existing, ...patch });
}

function saveRefund(mRefundId, data) {
  refunds.set(mRefundId, { m_refund_id: mRefundId, ...data, updated_at: new Date().toISOString() });
}

function getRefund(mRefundId) {
  return refunds.get(mRefundId);
}

function listOrders() {
  return Array.from(orders.values());
}

module.exports = {
  saveOrder,
  getOrder,
  updateOrder,
  saveRefund,
  getRefund,
  listOrders
};
