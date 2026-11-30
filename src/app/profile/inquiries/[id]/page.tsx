import { auth } from '@/auth'
import { prisma } from '@/lib/prisma'
import { notFound, redirect } from 'next/navigation'
import Link from 'next/link'
import { PageHeader } from '@/components/PageHeader'
import { InquiryStatusBadge } from '@/components/InquiryStatusBadge'
import { formatInquiryDateTime } from '@/lib/inquiry'

export const dynamic = 'force-dynamic'

// 내 문의 상세 + 관리자 답변
export default async function MyInquiryDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const session = await auth()
  const { id } = await params
  if (!session?.user?.id) redirect(`/login?callbackUrl=/profile/inquiries/${encodeURIComponent(id)}`)

  // 본인 문의가 아니면 존재 여부도 드러내지 않음
  const inquiry = await prisma.inquiry.findFirst({ where: { id, userId: session.user.id } })
  if (!inquiry) notFound()

  return (
    <div className="page-enter">
      <PageHeader title="문의 상세" />
      <div className="px-4 py-6 space-y-4">
        <section className="bg-white rounded-2xl shadow-sm p-5">
          <div className="flex items-start gap-2 mb-1">
            <h2 className="flex-1 min-w-0 font-bold text-gray-900 break-words">{inquiry.title}</h2>
            <InquiryStatusBadge status={inquiry.status} />
          </div>
          <p className="text-xs text-gray-400 mb-4">{formatInquiryDateTime(inquiry.createdAt)}</p>
          <p className="text-sm text-gray-700 whitespace-pre-wrap break-words leading-relaxed">{inquiry.content}</p>
        </section>

        {inquiry.answer ? (
          <section className="bg-orange-50 border border-orange-100 rounded-2xl p-5">
            <div className="flex items-center justify-between gap-2 mb-3">
              <h3 className="text-sm font-bold text-orange-700">🍊 관리자 답변</h3>
              {inquiry.answeredAt && <span className="text-xs text-orange-500">{formatInquiryDateTime(inquiry.answeredAt)}</span>}
            </div>
            <p className="text-sm text-gray-800 whitespace-pre-wrap break-words leading-relaxed">{inquiry.answer}</p>
          </section>
        ) : (
          <section className="bg-gray-50 rounded-2xl p-5 text-center text-sm text-gray-500">
            아직 답변이 등록되지 않았어요. 확인 후 답변드릴게요.
          </section>
        )}

        <Link href="/profile/inquiries" className="block text-center text-sm text-gray-500 underline">
          목록으로
        </Link>
      </div>
    </div>
  )
}
