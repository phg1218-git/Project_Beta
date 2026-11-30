import Link from 'next/link'
import { notFound, redirect } from 'next/navigation'
import { adminAuth } from '@/lib/admin-auth'
import { prisma } from '@/lib/prisma'
import { InquiryStatusBadge } from '@/components/InquiryStatusBadge'
import { AdminInquiryAnswer } from '@/components/AdminInquiryAnswer'
import { formatInquiryDateTime } from '@/lib/inquiry'
import { formatPhoneNumber } from '@/lib/utils'

export const dynamic = 'force-dynamic'

// 관리자 — 문의 상세 + 답변 작성
export default async function AdminInquiryDetailPage({ params }: { params: Promise<{ id: string }> }) {
  if (!await adminAuth()) redirect('/')
  const { id } = await params
  const inquiry = await prisma.inquiry.findUnique({
    where: { id },
    include: { user: { select: { name: true, email: true, phone: true } } },
  })
  if (!inquiry) notFound()

  const answeredBy = inquiry.answeredById
    ? await prisma.user.findUnique({ where: { id: inquiry.answeredById }, select: { name: true } })
    : null

  return (
    <div className="p-4 md:p-8 max-w-3xl">
      <Link href="/admin/inquiries" className="text-sm text-gray-500 hover:text-gray-700">← 문의 목록</Link>

      <section className="bg-white rounded-xl shadow-sm p-6 mt-4">
        <div className="flex items-start gap-3 mb-2">
          <h1 className="flex-1 min-w-0 text-xl font-bold text-gray-900 break-words">{inquiry.title}</h1>
          <InquiryStatusBadge status={inquiry.status} />
        </div>
        <p className="text-sm text-gray-500">
          {inquiry.user.email ? inquiry.user.name || '이름 없음' : '탈퇴 회원'}
          {inquiry.user.email && <> · {inquiry.user.email}</>}
          {inquiry.user.phone && <> · {formatPhoneNumber(inquiry.user.phone)}</>}
        </p>
        <p className="text-xs text-gray-400 mt-1">{formatInquiryDateTime(inquiry.createdAt)}</p>
        <p className="mt-5 text-sm text-gray-800 whitespace-pre-wrap break-words leading-relaxed">{inquiry.content}</p>
      </section>

      <section className="bg-white rounded-xl shadow-sm p-6 mt-4">
        <div className="flex items-center justify-between gap-2 mb-3">
          <h2 className="font-bold text-gray-900">답변</h2>
          {inquiry.answeredAt && (
            <span className="text-xs text-gray-400">
              {answeredBy?.name ? `${answeredBy.name} · ` : ''}{formatInquiryDateTime(inquiry.answeredAt)}
            </span>
          )}
        </div>
        <AdminInquiryAnswer inquiryId={inquiry.id} initialAnswer={inquiry.answer} />
      </section>
    </div>
  )
}
