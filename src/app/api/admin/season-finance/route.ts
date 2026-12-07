import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { superAdminAuth } from '@/lib/admin-auth'
import { currentSeason } from '@/lib/order-number'
import { parseRemittedAmount } from '@/lib/season-finance'
import { writeAuditLogTx } from '@/lib/audit-log'

export async function PUT(req: Request) {
  const session = await superAdminAuth()
  if (!session) return NextResponse.json({ error: '최고관리자 권한이 필요합니다.' }, { status: 403 })
  const body = await req.json().catch(() => null)
  const amount = parseRemittedAmount(body?.amount)
  if (amount === null || !Number.isInteger(body?.season)) {
    return NextResponse.json({ error: '시즌과 송금액을 확인해주세요.' }, { status: 400 })
  }
  try {
    const result = await prisma.$transaction(async (tx) => {
      const season = await currentSeason(tx)
      if (body.season !== season) return null
      const previous = await tx.orderSeason.findUnique({ where: { season }, select: { remittedAmount: true } })
      const updated = await tx.orderSeason.upsert({
        where: { season },
        create: { season, remittedAmount: amount },
        update: { remittedAmount: amount },
      })
      await writeAuditLogTx(tx, {
        adminId: session.user.id,
        action: 'update-season-remittance',
        targetType: 'season',
        targetId: String(season),
        before: { remittedAmount: previous?.remittedAmount ?? 0 },
        after: { remittedAmount: amount },
      })
      return updated
    })
    if (!result) return NextResponse.json({ error: '현재 시즌이 바뀌었습니다. 새로고침 후 다시 시도해주세요.' }, { status: 409 })
    return NextResponse.json({ season: result.season, remittedAmount: result.remittedAmount })
  } catch (error) {
    console.error('[Season finance] 송금액 저장 실패:', error instanceof Error ? error.message : 'unknown')
    return NextResponse.json({ error: '송금액을 저장하지 못했습니다.' }, { status: 500 })
  }
}
