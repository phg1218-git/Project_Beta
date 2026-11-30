import { Prisma } from '@prisma/client'
import { NextResponse } from 'next/server'
import { adminAuth } from '@/lib/admin-auth'
import { prisma } from '@/lib/prisma'
import { editOrder, OrderEditError, parseOrderEdit } from '@/lib/admin-edit-order'
import { complimentaryDetails } from '@/lib/complimentary-details'

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const session = await adminAuth()
    if (!session?.user || session.user.role !== 'ADMIN') return NextResponse.json({ error: '권한이 없습니다.' }, { status: 403 })
    const { id } = await params
    const order = await prisma.order.findUnique({ where: { id }, include: { items: true } })
    if (!order) return NextResponse.json({ error: '주문을 찾을 수 없습니다.' }, { status: 404 })
    const log = order.totalAmount === 0 ? await prisma.adminActionLog.findFirst({ where: { targetType: 'order', targetId: id, action: 'complimentary' }, orderBy: { createdAt: 'desc' } }) : null
    return NextResponse.json({ complimentary: complimentaryDetails(order, log) }, { headers: { 'Cache-Control': 'no-store' } })
  } catch {
    return NextResponse.json({ error: '증정 정보를 불러오지 못했습니다.' }, { status: 500 })
  }
}

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const session = await adminAuth()
    if (!session?.user || session.user.role !== 'ADMIN') return NextResponse.json({ error: '권한이 없습니다.' }, { status: 403 })
    const input = parseOrderEdit(await req.json().catch(() => null))
    const { id } = await params
    await prisma.$transaction(tx => editOrder(tx, id, session.user.id, input), { isolationLevel: Prisma.TransactionIsolationLevel.Serializable })
    return NextResponse.json({ success: true })
  } catch (error) {
    if (error instanceof OrderEditError) return NextResponse.json({ error: error.message }, { status: error.status })
    if (error instanceof Prisma.PrismaClientKnownRequestError && ['P2025', 'P2034'].includes(error.code)) return NextResponse.json({ error: '주문 또는 재고가 변경되었습니다. 새로고침 후 다시 수정해주세요.' }, { status: 409 })
    console.error('주문 수정 오류:', error)
    return NextResponse.json({ error: '주문 수정에 실패했습니다.' }, { status: 500 })
  }
}
