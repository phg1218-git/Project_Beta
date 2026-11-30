import test from 'node:test'
import assert from 'node:assert/strict'
import { sourceLoader } from './load-source.mjs'

const json = (body) => new Request('https://shop.example/api', {
  method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
})

test('문의 입력 검증: 공백·길이·타입', () => {
  const { parseInquiryInput, parseInquiryAnswer } = sourceLoader()('src/lib/inquiry.ts')
  assert.equal(parseInquiryInput(null).ok, false)
  assert.equal(parseInquiryInput({ title: '  ', content: '내용' }).ok, false)
  assert.equal(parseInquiryInput({ title: '제목', content: '   ' }).ok, false)
  assert.equal(parseInquiryInput({ title: 'a'.repeat(101), content: '내용' }).ok, false)
  assert.equal(parseInquiryInput({ title: '제목', content: 'a'.repeat(2001) }).ok, false)
  assert.deepEqual(parseInquiryInput({ title: ' 제목 ', content: ' 내용 ' }), { ok: true, value: { title: '제목', content: '내용' } })
  assert.equal(parseInquiryAnswer({ answer: '' }).ok, false)
  assert.equal(parseInquiryAnswer({ answer: 'a'.repeat(2001) }).ok, false)
  assert.deepEqual(parseInquiryAnswer({ answer: ' 답변 ' }), { ok: true, value: '답변' })
})

function userRoute(session) {
  const created = []
  const prisma = { inquiry: { create: async ({ data }) => { created.push(data); return { id: 'q1' } } } }
  const route = sourceLoader({
    '@/auth': { auth: async () => session },
    '@/lib/prisma': { prisma },
  })('src/app/api/inquiries/route.ts')
  return { route, created }
}

test('문의 작성: 로그인·프로필 필요, 작성자는 세션 회원으로 고정', async () => {
  let h = userRoute(null)
  assert.equal((await h.route.POST(json({ title: 't', content: 'c' }))).status, 401)
  h = userRoute({ user: { id: 'u1', profileComplete: false } })
  assert.equal((await h.route.POST(json({ title: 't', content: 'c' }))).status, 403)
  h = userRoute({ user: { id: 'u1', profileComplete: true } })
  assert.equal((await h.route.POST(json({ title: '', content: 'c' }))).status, 400)
  const res = await h.route.POST(json({ title: '배송 문의', content: '언제 오나요', userId: 'someone-else', status: 'ANSWERED' }))
  assert.equal(res.status, 201)
  assert.deepEqual(h.created, [{ userId: 'u1', title: '배송 문의', content: '언제 오나요' }])
})

function adminRoute({ admin = true, existing = { answer: null, status: 'OPEN' } } = {}) {
  const updates = []
  const logs = []
  const prisma = {
    inquiry: {
      findUnique: async () => existing,
      update: async ({ data }) => { updates.push(data) },
    },
    adminActionLog: { create: async ({ data }) => { logs.push(data) } },
    $transaction: async (fn) => fn(prisma),
  }
  const route = sourceLoader({
    '@/lib/admin-auth': { adminAuth: async () => admin ? { user: { id: 'admin1' } } : null },
    '@/lib/prisma': { prisma },
  })('src/app/api/admin/inquiries/[id]/answer/route.ts')
  const put = (body) => route.PUT(new Request('https://shop.example/api', {
    method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
  }), { params: Promise.resolve({ id: 'q1' }) })
  return { put, updates, logs }
}

test('관리자 답변: 권한·검증·없는 문의', async () => {
  assert.equal((await adminRoute({ admin: false }).put({ answer: '답변' })).status, 403)
  assert.equal((await adminRoute().put({ answer: '  ' })).status, 400)
  assert.equal((await adminRoute({ existing: null }).put({ answer: '답변' })).status, 404)
})

test('관리자 답변 등록은 답변 완료로 바꾸고 기록, 수정은 별도 기록', async () => {
  let h = adminRoute()
  assert.equal((await h.put({ answer: ' 내일 발송됩니다 ' })).status, 200)
  assert.equal(h.updates[0].answer, '내일 발송됩니다')
  assert.equal(h.updates[0].status, 'ANSWERED')
  assert.equal(h.updates[0].answeredById, 'admin1')
  assert.equal(h.logs[0].action, 'inquiry-answer')
  assert.equal(h.logs[0].targetType, 'inquiry')

  h = adminRoute({ existing: { answer: '이전 답변', status: 'ANSWERED' } })
  assert.equal((await h.put({ answer: '수정 답변' })).status, 200)
  assert.equal(h.logs[0].action, 'inquiry-answer-edit')
})
