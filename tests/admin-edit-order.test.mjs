import test from 'node:test'
import assert from 'node:assert/strict'
import { sourceLoader } from './load-source.mjs'

const { parseOrderEdit, editOrder } = sourceLoader()('src/lib/admin-edit-order.ts')
const stamp = new Date('2026-11-30T00:00:00Z')
const item = { id: 'i1', productId: 'p1', quantity: 2, unitPrice: 10000, shippedAt: null, recipientName: '수령인', recipientPhone: '010-1234-5678', recipientAddressBase: '서울시 주소', recipientAddressDetail: '' }
const order = { id: 'o1', status: 'DRAFT', updatedAt: stamp, totalAmount: 23000, shippingFee: 3000, paidAt: null, items: [item] }
const body = (changes = {}) => ({ buyerName: '주문자', buyerPhone: '010-9876-5432', expectedUpdatedAt: stamp.toISOString(), items: [{ ...item, quantity: 3 }], ...changes })
function fake(orderData = order, stock = 10) {
  const calls = []
  return { calls, $queryRaw: async () => [{ id: 'o1' }],
    order: { findUnique: async () => orderData, update: async a => calls.push(['order', a]) },
    product: { updateMany: async a => { calls.push(['stock', a]); return { count: stock >= (a.where.stock?.gte ?? 0) ? 1 : 0 } } },
    orderItem: { update: async a => calls.push(['item', a]) },
    adminActionLog: { create: async a => calls.push(['log', a]) },
  }
}
test('주문 수정 입력: 잘못된 수량, 전화번호, 중복 상품 차단', () => {
  for (const quantity of [0, -1, 1.5, 10000, '2', null]) assert.throws(() => parseOrderEdit(body({ items: [{ ...item, quantity }] })))
  assert.throws(() => parseOrderEdit(body({ buyerPhone: 'abc' })))
  assert.throws(() => parseOrderEdit(body({ items: [item, item] })))
  assert.throws(() => parseOrderEdit(null))
})
test('수량 증가: 주문 당시 단가·배송비 유지, 추가 재고 차감, 변경 이력', async () => {
  const tx = fake()
  await editOrder(tx, 'o1', 'admin', parseOrderEdit(body()))
  assert.equal(tx.calls.find(([k]) => k === 'order')[1].data.totalAmount, 33000)
  assert.deepEqual(tx.calls.find(([k]) => k === 'stock')[1], { where: { id: 'p1', stock: { gte: 1 } }, data: { stock: { decrement: 1 } } })
  assert.equal(tx.calls.at(-1)[1].data.action, 'edit-order')
})
test('수량 감소: 차이만큼 재고 복구', async () => {
  const tx = fake()
  await editOrder(tx, 'o1', 'admin', parseOrderEdit(body({ items: [{ ...item, quantity: 1 }] })))
  assert.equal(tx.calls.find(([k]) => k === 'stock')[1].data.stock.decrement, -1)
  assert.equal(tx.calls.find(([k]) => k === 'order')[1].data.totalAmount, 13000)
})
test('재고 부족 시 저장 중단', async () => {
  await assert.rejects(editOrder(fake(order, 0), 'o1', 'admin', parseOrderEdit(body())), /재고가 부족/)
})
test('오래된 주문, 취소 주문, 다른 주문 상품, 발송 수량 수정 차단', async () => {
  for (const [data, message] of [
    [{ ...order, updatedAt: new Date(stamp.getTime() + 1) }, /변경되었습니다/],
    [{ ...order, status: 'CANCELED' }, /취소된/],
    [{ ...order, items: [{ ...item, id: 'other' }] }, /일치하지/],
    [{ ...order, items: [{ ...item, shippedAt: stamp }] }, /발송된/],
  ]) {
    const tx = fake(data)
    await assert.rejects(editOrder(tx, 'o1', 'admin', parseOrderEdit(body())), message)
    assert.equal(tx.calls.length, 0)
  }
})
test('입금 완료 금액 변경은 별도 정산 확인 필수, 증정은 0원 유지', async () => {
  const paid = { ...order, paidAt: stamp, status: 'PAYMENT_CONFIRMED' }
  await assert.rejects(editOrder(fake(paid), 'o1', 'admin', parseOrderEdit(body())), /추가 입금/)
  await editOrder(fake(paid), 'o1', 'admin', parseOrderEdit(body({ confirmedAdjustment: true })))
  const tx = fake({ ...paid, totalAmount: 0, shippingFee: 0 })
  await editOrder(tx, 'o1', 'admin', parseOrderEdit(body()))
  assert.equal(tx.calls.find(([k]) => k === 'order')[1].data.totalAmount, 0)
})
test('발송 후 주소와 주문자 수정은 재고·금액 변경 없음', async () => {
  const tx = fake({ ...order, status: 'SHIPPING', paidAt: stamp, items: [{ ...item, shippedAt: stamp }] })
  await editOrder(tx, 'o1', 'admin', parseOrderEdit(body({ items: [{ ...item, recipientAddressBase: '수정 주소' }] })))
  assert.equal(tx.calls.some(([k]) => k === 'stock'), false)
  assert.equal(tx.calls.find(([k]) => k === 'item')[1].data.recipientAddressBase, '수정 주소')
})
test('수정 API는 비관리자 접근을 거절', async () => {
  const load = sourceLoader({ '@/lib/admin-auth': { adminAuth: async () => ({ user: { id: 'user', role: 'USER' } }) }, '@/lib/prisma': { prisma: {} } })
  const { PATCH } = load('src/app/api/admin/orders/[id]/edit/route.ts')
  const result = await PATCH(new Request('http://localhost', { method: 'PATCH' }), { params: Promise.resolve({ id: 'o1' }) })
  assert.equal(result.status, 403)
})

const giftLog = { beforeJson: JSON.stringify({ status: 'DEPOSIT_REQUESTED', totalAmount: 23000, shippingFee: 3000 }), afterJson: JSON.stringify({ paidAt: stamp.toISOString() }) }
function giftTx(changes = {}, log = giftLog) {
  const tx = fake({ ...order, totalAmount: 0, shippingFee: 0, status: 'PAYMENT_CONFIRMED', paidAt: stamp, ...changes })
  tx.adminActionLog.findFirst = async () => log
  tx.paymentRequest = { updateMany: async a => tx.calls.push(['payment', a]) }
  return tx
}
test('증정 해제: 변경한 수량과 원래 배송비 복원, 입금 대기 및 증정 확인 초기화', async () => {
  const tx = giftTx()
  await editOrder(tx, 'o1', 'admin', parseOrderEdit(body({ revokeComplimentary: true })))
  const data = tx.calls.find(([k]) => k === 'order')[1].data
  assert.equal(data.totalAmount, 33000)
  assert.equal(data.shippingFee, 3000)
  assert.equal(data.status, 'DRAFT')
  assert.equal(data.paidAt, null)
  assert.equal(data.requestedDepositAt, null)
  assert.equal(tx.calls.find(([k]) => k === 'payment')[1].data.confirmedAt, null)
  assert.equal(JSON.parse(tx.calls.at(-1)[1].data.afterJson).revokedComplimentary, true)
})
test('수량 변경 없는 증정 해제는 재고를 건드리지 않음', async () => {
  const tx = giftTx()
  await editOrder(tx, 'o1', 'admin', parseOrderEdit(body({ items: [item], revokeComplimentary: true })))
  assert.equal(tx.calls.some(([k]) => k === 'stock'), false)
  assert.equal(tx.calls.find(([k]) => k === 'order')[1].data.totalAmount, 23000)
})
test('증정 해제: 발송 주문·일반 무료 주문·누락/손상/과거 증정 기록 차단', async () => {
  for (const tx of [
    giftTx({ status: 'SHIPPING' }), giftTx({ items: [{ ...item, shippedAt: stamp }] }),
    giftTx({}, null), giftTx({}, { beforeJson: '{', afterJson: '{}' }),
    giftTx({}, { ...giftLog, afterJson: JSON.stringify({ paidAt: '2020-01-01' }) }),
    giftTx({ totalAmount: 23000 }),
  ]) {
    await assert.rejects(editOrder(tx, 'o1', 'admin', parseOrderEdit(body({ items: [item], revokeComplimentary: true }))), /증정/)
    assert.equal(tx.calls.length, 0)
  }
})
