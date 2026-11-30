import Link from 'next/link'
import { redirect } from 'next/navigation'
import type { Prisma } from '@prisma/client'
import { adminAuth } from '@/lib/admin-auth'
import { prisma } from '@/lib/prisma'
import { InquiryStatusBadge } from '@/components/InquiryStatusBadge'
import { formatInquiryDateTime } from '@/lib/inquiry'

export const dynamic = 'force-dynamic'

const PAGE_SIZE = 30

const TABS = [
  { key: 'OPEN', label: '답변 대기' },
  { key: 'ANSWERED', label: '답변 완료' },
  { key: 'all', label: '전체' },
] as const

interface PageProps {
  searchParams: Promise<{ status?: string; page?: string }>
}

// 관리자 — 전체 문의 목록
export default async function AdminInquiriesPage({ searchParams }: PageProps) {
  if (!await adminAuth()) redirect('/')
  const params = await searchParams
  const status = TABS.some((t) => t.key === params.status) ? params.status! : 'OPEN'
  const page = Math.max(1, parseInt(params.page ?? '1', 10) || 1)

  const where: Prisma.InquiryWhereInput = status === 'all' ? {} : { status: status as 'OPEN' | 'ANSWERED' }
  const [inquiries, total, openCount] = await Promise.all([
    prisma.inquiry.findMany({
      where,
      // 답변 대기는 오래된 문의부터 처리하도록 오름차순
      orderBy: { createdAt: status === 'OPEN' ? 'asc' : 'desc' },
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
      select: {
        id: true, title: true, status: true, createdAt: true, answeredAt: true,
        user: { select: { name: true, email: true } },
      },
    }),
    prisma.inquiry.count({ where }),
    prisma.inquiry.count({ where: { status: 'OPEN' } }),
  ])
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE))
  const href = (s: string, p = 1) => `/admin/inquiries?status=${s}&page=${p}`

  return (
    <div className="p-4 md:p-8">
      <div className="mb-6">
        <Link href="/admin" className="text-sm text-gray-500 hover:text-gray-700">← 대시보드</Link>
        <h1 className="text-2xl font-bold text-gray-900 mt-2">💬 1:1 문의</h1>
        <p className="text-gray-500 mt-1">답변 대기 {openCount.toLocaleString()}건</p>
      </div>

      <div className="flex gap-2 mb-4">
        {TABS.map((tab) => (
          <Link
            key={tab.key}
            href={href(tab.key)}
            className={`px-3 py-1.5 rounded-lg text-sm font-medium ${
              status === tab.key ? 'bg-orange-500 text-white' : 'bg-white text-gray-600 hover:bg-gray-100 shadow-sm'
            }`}
          >
            {tab.label}
          </Link>
        ))}
      </div>

      <div className="bg-white rounded-xl shadow-sm overflow-hidden">
        {inquiries.length === 0 ? (
          <div className="p-8 text-center text-gray-500">문의가 없습니다.</div>
        ) : (
          <ul className="divide-y divide-gray-100">
            {inquiries.map((inquiry) => (
              <li key={inquiry.id}>
                <Link href={`/admin/inquiries/${inquiry.id}`} className="flex items-center gap-4 px-4 py-4 hover:bg-gray-50">
                  <div className="flex-1 min-w-0">
                    <p className="font-medium text-gray-900 truncate">{inquiry.title}</p>
                    <p className="text-xs text-gray-500 mt-1">
                      {inquiry.user.email ? inquiry.user.name || '이름 없음' : '탈퇴 회원'}
                      {inquiry.user.email && <span className="text-gray-400"> · {inquiry.user.email}</span>}
                      <span className="text-gray-400"> · {formatInquiryDateTime(inquiry.createdAt)}</span>
                    </p>
                  </div>
                  <InquiryStatusBadge status={inquiry.status} />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>

      {totalPages > 1 && (
        <div className="flex items-center justify-center gap-2 mt-6">
          {page > 1 && <Link href={href(status, page - 1)} className="px-3 py-2 text-sm border border-gray-200 rounded-lg hover:bg-gray-100">이전</Link>}
          <span className="text-sm text-gray-600">{page} / {totalPages}</span>
          {page < totalPages && <Link href={href(status, page + 1)} className="px-3 py-2 text-sm border border-gray-200 rounded-lg hover:bg-gray-100">다음</Link>}
        </div>
      )}
    </div>
  )
}
