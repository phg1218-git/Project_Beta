export function complimentaryDetails(
  order: { totalAmount: number; status: string; paidAt: Date | null; items: { shippedAt: Date | null }[] },
  log: { beforeJson: string | null; afterJson: string | null } | null,
) {
  if (order.totalAmount !== 0 || !order.paidAt || !log) return null
  try {
    const before = JSON.parse(log.beforeJson ?? 'null')
    const after = JSON.parse(log.afterJson ?? 'null')
    if (!after?.paidAt || new Date(after.paidAt).getTime() !== order.paidAt.getTime()) return null
    if (!['DRAFT', 'DEPOSIT_REQUESTED'].includes(before?.status) || !Number.isSafeInteger(before?.shippingFee) || before.shippingFee < 0) return null
    return {
      shippingFee: before.shippingFee as number,
      canRevoke: order.status === 'PAYMENT_CONFIRMED' && order.items.every(item => !item.shippedAt),
    }
  } catch { return null }
}
