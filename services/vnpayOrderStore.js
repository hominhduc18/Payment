/**
 * Lưu đơn VNPay in-memory + Set idempotent IPN
 */

const orders = new Map();
const confirmedTxnRefs = new Set();

function saveOrder(txnRef, data) {
  const record = {
    txnRef,
    ...data,
    updatedAt: new Date().toISOString()
  };
  orders.set(txnRef, record);
  return record;
}

function getOrder(txnRef) {
  return orders.get(txnRef);
}

function updateOrder(txnRef, patch) {
  const existing = orders.get(txnRef) || { txnRef };
  return saveOrder(txnRef, { ...existing, ...patch });
}

function isTxnConfirmed(txnRef) {
  return confirmedTxnRefs.has(txnRef);
}

function markTxnConfirmed(txnRef) {
  confirmedTxnRefs.add(txnRef);
}

function listOrders() {
  return Array.from(orders.values());
}

module.exports = {
  saveOrder,
  getOrder,
  updateOrder,
  isTxnConfirmed,
  markTxnConfirmed,
  listOrders
};
