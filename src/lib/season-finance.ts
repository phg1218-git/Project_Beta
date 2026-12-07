import { prisma } from '@/lib/prisma'
import { currentSeason } from '@/lib/order-number'

export function boxWeight(name: string): 10 | 5 | null {
  // 상품명에 명시된 상자 무게만 수익 계산에 포함한다.
  if (/(^|[^\d])10\s*kg(?!\d)/i.test(name)) return 10
  if (/(^|[^\d])5\s*kg(?!\d)/i.test(name)) return 5
  return null
}

export function boxProfit(name: string, quantity: number): number {
  const weight = boxWeight(name)
  return weight === 10 ? quantity * 5000 : weight === 5 ? quantity * 3000 : 0
}

export function parseRemittedAmount(value: unknown): number | null {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 && value <= 2147483647
    ? value : null
}

export async function getSeasonFinance() {
  const season = await currentSeason(prisma)
  const [orders, seasonRow] = await Promise.all([
    prisma.order.findMany({
      where: {
        orderNumber: { startsWith: `${season}-` },
        status: { in: ['PAYMENT_CONFIRMED', 'SHIPPING', 'DELIVERED'] },
        totalAmount: { gt: 0 }, // 관리자 증정처리는 입금액이 0원이므로 정산에서 제외
      },
      select: {
        totalAmount: true,
        items: { select: { quantity: true, productNameSnapshot: true, product: { select: { name: true } } } },
      },
    }),
    prisma.orderSeason.findUnique({ where: { season }, select: { remittedAmount: true } }),
  ])
  const paidOrders = orders.filter((order) => order.totalAmount > 0)
  const sales = paidOrders.reduce((sum, order) => sum + order.totalAmount, 0)
  let tenKgBoxes = 0
  let fiveKgBoxes = 0
  for (const order of paidOrders) {
    for (const item of order.items) {
      const weight = boxWeight(item.productNameSnapshot ?? item.product.name)
      if (weight === 10) tenKgBoxes += item.quantity
      if (weight === 5) fiveKgBoxes += item.quantity
    }
  }
  const tenKgProfit = tenKgBoxes * 5000
  const fiveKgProfit = fiveKgBoxes * 3000
  const profit = tenKgProfit + fiveKgProfit
  const remittedAmount = seasonRow?.remittedAmount ?? 0
  return { season, sales, profit, tenKgBoxes, fiveKgBoxes, tenKgProfit, fiveKgProfit, scheduledAmount: sales - profit - remittedAmount, remittedAmount }
}
