import test from 'node:test'
import assert from 'node:assert/strict'
import { sourceLoader } from './load-source.mjs'

test('시즌 매출과 10kg·5kg 상자 수익을 계산하고 다른 시즌은 제외', async () => {
  let query
  const prisma = {
    order: { findMany: async (options) => {
      query = options
      return [
        { totalAmount: 80000, items: [
          { quantity: 2, productNameSnapshot: '제주 귤 10kg', product: { name: '변경된 이름 5kg' } },
          { quantity: 1, productNameSnapshot: '귤 5kg', product: { name: '귤 5kg' } },
        ] },
        { totalAmount: 30000, items: [{ quantity: 3, productNameSnapshot: null, product: { name: '조생귤 5kg' } }] },
        { totalAmount: 0, items: [{ quantity: 2, productNameSnapshot: '증정 귤 10kg', product: { name: '증정 귤 10kg' } }] },
      ]
    } },
    orderSeason: { findUnique: async () => ({ remittedAmount: 50000 }) },
  }
  const { getSeasonFinance, boxProfit, parseRemittedAmount } = sourceLoader({
    '@/lib/prisma': { prisma },
    '@/lib/order-number': { currentSeason: async () => 2026 },
  })('src/lib/season-finance.ts')
  assert.deepEqual(await getSeasonFinance(), {
    season: 2026, sales: 110000, profit: 22000, tenKgBoxes: 2, fiveKgBoxes: 4,
    tenKgProfit: 10000, fiveKgProfit: 12000,
    scheduledAmount: 38000, remittedAmount: 50000,
  })
  assert.equal(query.where.orderNumber.startsWith, '2026-')
  assert.deepEqual(query.where.status.in, ['PAYMENT_CONFIRMED', 'SHIPPING', 'DELIVERED'])
  assert.deepEqual(query.where.totalAmount, { gt: 0 })
  assert.equal(boxProfit('귤 15kg', 2), 0)
  assert.equal(parseRemittedAmount(-1), null)
  assert.equal(parseRemittedAmount(1.5), null)
  assert.equal(parseRemittedAmount(3000), 3000)
})

test('송금액 저장은 최고관리자와 현재 시즌에만 허용하고 이력을 남긴다', async () => {
  let saved = 0
  let audit
  const prisma = {
    orderSeason: {
      aggregate: async () => ({ _max: { season: null } }),
      findUnique: async () => ({ remittedAmount: saved }),
      upsert: async ({ create, update }) => {
        saved = update.remittedAmount
        return { season: create.season, remittedAmount: saved }
      },
    },
    $transaction: async (fn) => fn(prisma),
  }
  const mocks = {
    '@/lib/prisma': { prisma },
    '@/lib/admin-auth': { superAdminAuth: async () => ({ user: { id: 'owner' } }) },
    '@/lib/order-number': { currentSeason: async () => 2026 },
    '@/lib/audit-log': { writeAuditLogTx: async (_tx, entry) => { audit = entry } },
  }
  const { PUT } = sourceLoader(mocks)('src/app/api/admin/season-finance/route.ts')
  const request = (body) => new Request('https://example.com/api/admin/season-finance', {
    method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
  })
  assert.equal((await PUT(request({ season: 2025, amount: 1000 }))).status, 409)
  assert.equal((await PUT(request({ season: 2026, amount: -1 }))).status, 400)
  assert.equal((await PUT(request({ season: 2026, amount: 3000 }))).status, 200)
  assert.equal(saved, 3000)
  assert.deepEqual(audit.before, { remittedAmount: 0 })
  assert.deepEqual(audit.after, { remittedAmount: 3000 })
  const denied = sourceLoader({ ...mocks, '@/lib/admin-auth': { superAdminAuth: async () => null } })('src/app/api/admin/season-finance/route.ts')
  assert.equal((await denied.PUT(request({ season: 2026, amount: 9000 }))).status, 403)
  assert.equal(saved, 3000)
})
