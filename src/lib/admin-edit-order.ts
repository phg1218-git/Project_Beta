import type { Prisma } from '@prisma/client'
import { complimentaryDetails } from '@/lib/complimentary-details'

export class OrderEditError extends Error {
  constructor(message: string, public status = 400) { super(message) }
}

function text(value: unknown, label: string, max: number, optional = false) {
  if (typeof value !== 'string' || value.trim().length > max || (!optional && !value.trim())) {
    throw new OrderEditError(`${label}을(를) ${optional ? '0' : '1'}~${max}자로 입력해주세요.`)
  }
  return value.trim()
}
function phone(value: unknown) {
  const result = text(value, '전화번호', 30)
  if (!/^[+\d ()-]+$/.test(result) || result.replace(/\D/g, '').length < 9) throw new OrderEditError('전화번호를 확인해주세요.')
  return result
}

export function parseOrderEdit(body: unknown) {
  if (!body || typeof body !== 'object') throw new OrderEditError('잘못된 요청입니다.')
  const b = body as Record<string, unknown>
  if (b.revokeComplimentary !== undefined && typeof b.revokeComplimentary !== 'boolean') throw new OrderEditError('증정 해제 여부를 확인해주세요.')
  if (typeof b.expectedUpdatedAt !== 'string' || !Number.isFinite(Date.parse(b.expectedUpdatedAt))) throw new OrderEditError('주문을 새로고침해주세요.')
  if (!Array.isArray(b.items) || !b.items.length || b.items.length > 100) throw new OrderEditError('상품 목록을 확인해주세요.')
  const items = b.items.map((raw: unknown) => {
    if (!raw || typeof raw !== 'object') throw new OrderEditError('상품 정보를 확인해주세요.')
    const item = raw as Record<string, unknown>
    if (!Number.isSafeInteger(item.quantity) || Number(item.quantity) < 1 || Number(item.quantity) > 9999) throw new OrderEditError('수량은 1~9,999 사이 정수로 입력해주세요.')
    return {
      id: text(item.id, '상품 ID', 100), quantity: Number(item.quantity),
      recipientName: text(item.recipientName, '수령인', 100), recipientPhone: phone(item.recipientPhone),
      recipientAddressBase: text(item.recipientAddressBase, '기본 주소', 300),
      recipientAddressDetail: text(item.recipientAddressDetail ?? '', '상세 주소', 300, true),
    }
  })
  if (new Set(items.map(i => i.id)).size !== items.length) throw new OrderEditError('중복된 상품입니다.')
  return { buyerName: text(b.buyerName, '주문자명', 100), buyerPhone: phone(b.buyerPhone), items,
    expectedUpdatedAt: new Date(b.expectedUpdatedAt), confirmedAdjustment: b.confirmedAdjustment === true, revokeComplimentary: b.revokeComplimentary === true }
}

// Caller uses a serializable transaction; order lock precedes product locks.
export async function editOrder(tx: Prisma.TransactionClient, id: string, adminId: string, input: ReturnType<typeof parseOrderEdit>) {
  await tx.$queryRaw`SELECT "id" FROM "Order" WHERE "id" = ${id} FOR UPDATE`
  const order = await tx.order.findUnique({ where: { id }, include: { items: true } })
  if (!order) throw new OrderEditError('주문을 찾을 수 없습니다.', 404)
  if (order.updatedAt.getTime() !== input.expectedUpdatedAt.getTime()) throw new OrderEditError('주문이 변경되었습니다. 새로고침 후 다시 수정해주세요.', 409)
  if (order.status === 'CANCELED') throw new OrderEditError('취소된 주문은 수정할 수 없습니다.')
  if (order.items.length !== input.items.length || input.items.some(i => !order.items.some(o => o.id === i.id))) throw new OrderEditError('주문의 상품 목록이 일치하지 않습니다.')
  const deltas = new Map<string, number>()
  let amountDelta = 0
  for (const item of input.items) {
    const old = order.items.find(o => o.id === item.id)!
    const delta = item.quantity - old.quantity
    if (delta && (old.shippedAt || order.status === 'DELIVERED')) throw new OrderEditError('발송된 상품의 수량은 수정할 수 없습니다.')
    deltas.set(old.productId, (deltas.get(old.productId) ?? 0) + delta)
    amountDelta += delta * old.unitPrice
  }
  // Complimentary orders retain their zero total even though item prices remain recorded.
  let shippingFee = order.shippingFee
  if (input.revokeComplimentary) {
    const log = await tx.adminActionLog.findFirst({ where: { targetType: 'order', targetId: id, action: 'complimentary' }, orderBy: { createdAt: 'desc' } })
    const details = complimentaryDetails(order, log)
    if (!details) throw new OrderEditError('현재 증정 주문이 아니거나 증정 전 기록을 확인할 수 없습니다.')
    if (!details.canRevoke) throw new OrderEditError('발송 전 증정 주문만 증정을 해제할 수 있습니다.')
    shippingFee = details.shippingFee
  }
  const totalAmount = input.revokeComplimentary
    ? input.items.reduce((sum, item) => sum + item.quantity * order.items.find(old => old.id === item.id)!.unitPrice, shippingFee)
    : order.totalAmount === 0 ? 0 : order.totalAmount + amountDelta
  if (!Number.isSafeInteger(totalAmount) || totalAmount < 0 || totalAmount > 2147483647) throw new OrderEditError('주문 금액 범위를 초과했습니다.')
  if (!input.revokeComplimentary && totalAmount !== order.totalAmount && order.paidAt && !input.confirmedAdjustment) throw new OrderEditError('추가 입금 또는 환불 처리 확인에 동의해주세요.')
  await tx.order.update({ where: { id, updatedAt: input.expectedUpdatedAt }, data: {
    buyerName: input.buyerName, buyerPhone: input.buyerPhone, totalAmount,
    ...(input.revokeComplimentary ? { shippingFee, status: 'DRAFT', paidAt: null, requestedDepositAt: null } : {}),
  } })
  if (input.revokeComplimentary) await tx.paymentRequest.updateMany({
    where: { orderId: id }, data: { confirmedAt: null, confirmedByAdminId: null, note: '관리자 증정 해제 — 입금 대기' },
  })
  for (const [productId, delta] of [...deltas].sort(([a], [b]) => a.localeCompare(b))) {
    if (!delta) continue
    const result = await tx.product.updateMany({ where: { id: productId, ...(delta > 0 ? { stock: { gte: delta } } : {}) }, data: { stock: { decrement: delta } } })
    if (!result.count) throw new OrderEditError('추가 수량에 필요한 재고가 부족합니다.', 409)
  }
  for (const { id: itemId, ...data } of input.items) await tx.orderItem.update({ where: { id: itemId }, data })
  await tx.adminActionLog.create({ data: {
    adminId, action: 'edit-order', targetType: 'order', targetId: id,
    beforeJson: JSON.stringify({ buyerName: order.buyerName, buyerPhone: order.buyerPhone, totalAmount: order.totalAmount, shippingFee: order.shippingFee, status: order.status, paidAt: order.paidAt, items: order.items }),
    afterJson: JSON.stringify({ buyerName: input.buyerName, buyerPhone: input.buyerPhone, totalAmount, shippingFee, status: input.revokeComplimentary ? 'DRAFT' : order.status, paidAt: input.revokeComplimentary ? null : order.paidAt, revokedComplimentary: input.revokeComplimentary, items: input.items, adjustmentAmount: totalAmount - order.totalAmount, confirmedAdjustment: input.confirmedAdjustment }),
  } })
}
