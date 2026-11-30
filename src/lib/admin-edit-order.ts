import type { Prisma } from '@prisma/client'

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
    expectedUpdatedAt: new Date(b.expectedUpdatedAt), confirmedAdjustment: b.confirmedAdjustment === true }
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
  const totalAmount = order.totalAmount === 0 ? 0 : order.totalAmount + amountDelta
  if (!Number.isSafeInteger(totalAmount) || totalAmount < 0 || totalAmount > 2147483647) throw new OrderEditError('주문 금액 범위를 초과했습니다.')
  if (totalAmount !== order.totalAmount && order.paidAt && !input.confirmedAdjustment) throw new OrderEditError('추가 입금 또는 환불 처리 확인에 동의해주세요.')
  await tx.order.update({ where: { id, updatedAt: input.expectedUpdatedAt }, data: { buyerName: input.buyerName, buyerPhone: input.buyerPhone, totalAmount } })
  for (const [productId, delta] of [...deltas].sort(([a], [b]) => a.localeCompare(b))) {
    if (!delta) continue
    const result = await tx.product.updateMany({ where: { id: productId, ...(delta > 0 ? { stock: { gte: delta } } : {}) }, data: { stock: { decrement: delta } } })
    if (!result.count) throw new OrderEditError('추가 수량에 필요한 재고가 부족합니다.', 409)
  }
  for (const { id: itemId, ...data } of input.items) await tx.orderItem.update({ where: { id: itemId }, data })
  await tx.adminActionLog.create({ data: {
    adminId, action: 'edit-order', targetType: 'order', targetId: id,
    beforeJson: JSON.stringify({ buyerName: order.buyerName, buyerPhone: order.buyerPhone, totalAmount: order.totalAmount, items: order.items }),
    afterJson: JSON.stringify({ buyerName: input.buyerName, buyerPhone: input.buyerPhone, totalAmount, items: input.items, adjustmentAmount: totalAmount - order.totalAmount, confirmedAdjustment: input.confirmedAdjustment }),
  } })
}
