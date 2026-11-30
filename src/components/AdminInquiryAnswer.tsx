'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { INQUIRY_ANSWER_MAX } from '@/lib/inquiry'

export function AdminInquiryAnswer({ inquiryId, initialAnswer }: { inquiryId: string; initialAnswer: string | null }) {
  const router = useRouter()
  const [answer, setAnswer] = useState(initialAnswer || '')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null)
  const changed = answer.trim() !== (initialAnswer || '') && answer.trim().length > 0

  const save = async () => {
    setBusy(true)
    setMessage(null)
    try {
      const res = await fetch(`/api/admin/inquiries/${inquiryId}/answer`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ answer }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        setMessage({ ok: false, text: data.error || '답변 저장에 실패했습니다.' })
        return
      }
      setMessage({ ok: true, text: initialAnswer ? '답변을 수정했습니다.' : '답변을 등록했습니다. 작성자 문의 화면에 바로 표시됩니다.' })
      router.refresh()
    } catch {
      setMessage({ ok: false, text: '네트워크 오류가 발생했습니다.' })
    } finally {
      setBusy(false)
    }
  }

  return (
    <div>
      <textarea
        value={answer}
        onChange={(e) => setAnswer(e.target.value)}
        maxLength={INQUIRY_ANSWER_MAX}
        rows={8}
        aria-label="답변 내용"
        className="w-full rounded-lg border border-gray-200 p-3 text-sm focus:outline-none focus:border-orange-400 resize-y"
        placeholder="작성자에게 보여질 답변을 입력하세요."
      />
      <div className="flex items-center justify-between mt-2">
        <span className="text-xs text-gray-400">{answer.length.toLocaleString()} / {INQUIRY_ANSWER_MAX.toLocaleString()}</span>
        <button
          type="button"
          onClick={save}
          disabled={!changed || busy}
          className="px-4 py-2 rounded-lg bg-orange-500 text-sm font-semibold text-white hover:bg-orange-600 disabled:opacity-40"
        >
          {busy ? '저장 중...' : initialAnswer ? '답변 수정' : '답변 등록'}
        </button>
      </div>
      {message && (
        <p role={message.ok ? 'status' : 'alert'} className={`mt-2 text-sm ${message.ok ? 'text-green-700' : 'text-red-600'}`}>
          {message.text}
        </p>
      )}
    </div>
  )
}
