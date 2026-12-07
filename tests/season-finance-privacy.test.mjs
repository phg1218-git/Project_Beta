import test from 'node:test'
import assert from 'node:assert/strict'
import { sourceLoader } from './load-source.mjs'

test('일반 관리자는 조회 API에서 송금 기록을 필터로 요청해도 볼 수 없다', async () => {
  const observed = []
  const prisma = { adminActionLog: {
    findMany: async ({ where }) => { observed.push(where); return [] },
    count: async ({ where }) => { observed.push(where); return 0 },
  } }
  const route = (isSuperAdmin) => sourceLoader({
    '@/lib/admin-auth': { adminAuth: async () => ({ user: { id: 'admin', role: 'ADMIN', isSuperAdmin } }) },
    '@/lib/prisma': { prisma },
  })('src/app/api/admin/logs/route.ts')

  const ordinary = route(false)
  await ordinary.GET(new Request('https://example.com/api/admin/logs'))
  await ordinary.GET(new Request('https://example.com/api/admin/logs?action=update-season-remittance'))
  assert.deepEqual(observed.map((where) => where.action), Array(4).fill({ not: 'update-season-remittance' }))

  observed.length = 0
  const owner = route(true)
  await owner.GET(new Request('https://example.com/api/admin/logs?action=update-season-remittance'))
  assert.deepEqual(observed.map((where) => where.action), Array(2).fill('update-season-remittance'))
})
