import { adminAuth } from '@/lib/admin-auth'
import { prisma } from '@/lib/prisma'
import { parseInquiryAnswer } from '@/lib/inquiry'
import { NextResponse } from 'next/server'

// 관리자 답변 등록·수정. 처음 등록하면 답변 완료로 바뀌고, 이후 수정도 기록한다.
export async function PUT(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await adminAuth()
  if (!session?.user) return NextResponse.json({ error: '권한이 없습니다.' }, { status: 403 })
  const { id } = await params
  const body = await req.json().catch(() => null)
  const parsed = parseInquiryAnswer(body)
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 })
  const answer = parsed.value
  try {
    const found = await prisma.$transaction(async (tx) => {
      const inquiry = await tx.inquiry.findUnique({ where: { id }, select: { answer: true, status: true } })
      if (!inquiry) return false
      await tx.inquiry.update({
        where: { id },
        data: { answer, status: 'ANSWERED', answeredAt: new Date(), answeredById: session.user.id },
      })
      await tx.adminActionLog.create({ data: {
        adminId: session.user.id,
        action: inquiry.answer ? 'inquiry-answer-edit' : 'inquiry-answer',
        targetType: 'inquiry',
        targetId: id,
        beforeJson: JSON.stringify({ status: inquiry.status, answer: inquiry.answer }),
        afterJson: JSON.stringify({ status: 'ANSWERED', answer }),
      } })
      return true
    })
    if (!found) return NextResponse.json({ error: '문의를 찾을 수 없습니다.' }, { status: 404 })
    return NextResponse.json({ success: true })
  } catch (error) {
    console.error('[Inquiry] 답변 저장 실패:', error instanceof Error ? error.message : error)
    return NextResponse.json({ error: '답변 저장에 실패했습니다.' }, { status: 500 })
  }
}
