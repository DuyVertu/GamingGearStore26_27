export const formatOrderCode = (order) => {
  if (!order) return '—';
  if (typeof order === 'string') {
    return `GG${order.slice(-6).toUpperCase()}`;
  }
  if (order.orderCode) {
    return order.orderCode;
  }
  if (order._id) {
    return `GG${String(order._id).slice(-6).toUpperCase()}`;
  }
  return '—';
};
