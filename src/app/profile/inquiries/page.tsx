import { auth } from '@/auth'
import { prisma } from '@/lib/prisma'
import { redirect } from 'next/navigation'
import Link from 'next/link'
import { PageHeader } from '@/components/PageHeader'
import { InquiryStatusBadge } from '@/components/InquiryStatusBadge'

export const dynamic = 'force-dynamic'

// 내 문의 목록 — 본인이 작성한 문의만 조회
export default async function MyInquiriesPage() {
  const session = await auth()
  if (!session?.user?.id) redirect('/login?callbackUrl=/profile/inquiries')

  const inquiries = await prisma.inquiry.findMany({
    where: { userId: session.user.id },
    orderBy: { createdAt: 'desc' },
    select: { id: true, title: true, status: true, createdAt: true },
  })

  return (
    <div className="page-enter">
      <PageHeader
        title="1:1 문의"
        description="관리자에게 남긴 문의와 답변을 확인하세요"
        action={
          <Link href="/profile/inquiries/new" className="shrink-0 px-3 py-2 text-sm font-semibold text-white bg-orange-500 rounded-xl hover:bg-orange-600">
            문의하기
          </Link>
        }
      />
      <div className="p-4">
        {inquiries.length === 0 ? (
          <div className="text-center py-16">
            <div className="text-5xl mb-4">💬</div>
            <p className="text-gray-500">아직 남긴 문의가 없어요.</p>
            <Link href="/profile/inquiries/new" className="inline-block mt-4 px-6 py-2 bg-orange-500 text-white font-semibold rounded-full">
              문의 남기기
            </Link>
          </div>
        ) : (
          <ul className="bg-white rounded-2xl shadow-sm overflow-hidden divide-y divide-gray-100">
            {inquiries.map((inquiry) => (
              <li key={inquiry.id}>
                <Link href={`/profile/inquiries/${inquiry.id}`} className="flex items-center gap-3 px-4 py-4 hover:bg-gray-50">
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-semibold text-gray-900 truncate">{inquiry.title}</p>
                    <p className="text-xs text-gray-400 mt-1">{new Date(inquiry.createdAt).toLocaleDateString('ko-KR', { timeZone: 'Asia/Seoul' })}</p>
                  </div>
                  <InquiryStatusBadge status={inquiry.status} />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  )
}
