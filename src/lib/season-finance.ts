import { prisma } from '@/lib/prisma'
import { currentSeason } from '@/lib/order-number'

export function boxProfit(name: string, quantity: number): number {
  // 상품명에 명시된 상자 무게만 수익 계산에 포함한다.
  if (/(^|[^\d])10\s*kg(?!\d)/i.test(name)) return quantity * 5000
  if (/(^|[^\d])5\s*kg(?!\d)/i.test(name)) return quantity * 3000
  return 0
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
      },
      select: {
        totalAmount: true,
        items: { select: { quantity: true, productNameSnapshot: true, product: { select: { name: true } } } },
      },
    }),
    prisma.orderSeason.findUnique({ where: { season }, select: { remittedAmount: true } }),
  ])
  const sales = orders.reduce((sum, order) => sum + order.totalAmount, 0)
  const profit = orders.reduce((sum, order) => sum + order.items.reduce(
    (itemSum, item) => itemSum + boxProfit(item.productNameSnapshot ?? item.product.name, item.quantity), 0,
  ), 0)
  return { season, sales, profit, scheduledAmount: sales - profit, remittedAmount: seasonRow?.remittedAmount ?? 0 }
}
