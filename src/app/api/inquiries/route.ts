import { auth } from '@/auth'
import { prisma } from '@/lib/prisma'
import { parseInquiryInput } from '@/lib/inquiry'
import { NextResponse } from 'next/server'

// 회원 문의 작성
export async function POST(req: Request) {
  const session = await auth()
  if (!session?.user?.id) return NextResponse.json({ error: '로그인이 필요합니다.' }, { status: 401 })
  if (!session.user.profileComplete) {
    return NextResponse.json({ error: '기본 정보를 먼저 입력해주세요.' }, { status: 403 })
  }
  const body = await req.json().catch(() => null)
  const parsed = parseInquiryInput(body)
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 })
  try {
    const inquiry = await prisma.inquiry.create({
      data: { userId: session.user.id, ...parsed.value },
      select: { id: true },
    })
    return NextResponse.json({ id: inquiry.id }, { status: 201 })
  } catch (error) {
    console.error('[Inquiry] 문의 등록 실패:', error instanceof Error ? error.message : error)
    return NextResponse.json({ error: '문의 등록에 실패했습니다. 잠시 후 다시 시도해주세요.' }, { status: 500 })
  }
}
