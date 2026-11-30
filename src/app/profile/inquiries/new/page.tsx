'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { PageHeader } from '@/components/PageHeader'
import { INQUIRY_CONTENT_MAX, INQUIRY_TITLE_MAX } from '@/lib/inquiry'

// 문의 작성
export default function NewInquiryPage() {
  const router = useRouter()
  const [title, setTitle] = useState('')
  const [content, setContent] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (busy) return
    setBusy(true)
    setError('')
    try {
      const res = await fetch('/api/inquiries', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title, content }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        setError(data.error || '문의 등록에 실패했습니다.')
        setBusy(false)
        return
      }
      // 이동 중 중복 제출을 막기 위해 busy 상태 유지
      router.replace(`/profile/inquiries/${data.id}`)
      router.refresh()
    } catch {
      setError('네트워크 오류가 발생했습니다. 다시 시도해주세요.')
      setBusy(false)
    }
  }

  return (
    <div className="page-enter">
      <PageHeader title="문의 남기기" description="주문·배송·상품 등 궁금한 점을 남겨주세요" />
      <form onSubmit={submit} className="px-4 py-6 space-y-4">
        <div className="bg-white rounded-2xl shadow-sm p-5 space-y-4">
          <label className="block">
            <span className="block text-sm font-semibold text-gray-800 mb-1">제목</span>
            <input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              maxLength={INQUIRY_TITLE_MAX}
              required
              className="w-full px-3 py-2.5 text-sm border border-gray-200 rounded-xl focus:outline-none focus:border-orange-400"
              placeholder="예) 배송일 문의드립니다"
            />
          </label>
          <label className="block">
            <span className="block text-sm font-semibold text-gray-800 mb-1">내용</span>
            <textarea
              value={content}
              onChange={(e) => setContent(e.target.value)}
              maxLength={INQUIRY_CONTENT_MAX}
              required
              rows={8}
              className="w-full px-3 py-2.5 text-sm border border-gray-200 rounded-xl focus:outline-none focus:border-orange-400 resize-y"
              placeholder="주문 관련 문의라면 주문번호를 함께 적어주세요."
            />
            <span className="block text-right text-xs text-gray-400 mt-1">
              {content.length.toLocaleString()} / {INQUIRY_CONTENT_MAX.toLocaleString()}
            </span>
          </label>
          <p className="text-xs text-gray-500">작성한 문의는 본인과 관리자만 볼 수 있습니다. 등록 후에는 수정할 수 없어요.</p>
        </div>

        {error && (
          <p role="alert" className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-xl px-4 py-3">{error}</p>
        )}

        <button
          type="submit"
          disabled={busy || !title.trim() || !content.trim()}
          className="w-full py-3.5 bg-orange-500 text-white font-bold rounded-xl hover:bg-orange-600 disabled:opacity-50"
        >
          {busy ? '등록 중...' : '문의 등록'}
        </button>
        <Link href="/profile/inquiries" className="block text-center text-sm text-gray-500 underline">
          목록으로
        </Link>
      </form>
    </div>
  )
}
