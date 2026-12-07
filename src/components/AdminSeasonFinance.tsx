'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'

type Finance = {
  season: number
  profit: number
  tenKgBoxes: number
  fiveKgBoxes: number
  tenKgProfit: number
  fiveKgProfit: number
  scheduledAmount: number
  remittedAmount: number
}

export function AdminSeasonFinance({ finance }: { finance: Finance }) {
  const router = useRouter()
  const [editing, setEditing] = useState(false)
  const [amount, setAmount] = useState(String(finance.remittedAmount))
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function save() {
    const parsed = Number(amount)
    if (!/^\d+$/.test(amount) || !Number.isSafeInteger(parsed) || parsed > 2147483647) {
      setError('송금액은 0원 이상의 정수로 입력해주세요.')
      return
    }
    setBusy(true)
    setError('')
    try {
      const response = await fetch('/api/admin/season-finance', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ season: finance.season, amount: parsed }),
      })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error || '송금액을 저장하지 못했습니다.')
      setEditing(false)
      router.refresh()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : '송금액을 저장하지 못했습니다.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="bg-gradient-to-r from-orange-500 to-yellow-400 rounded-xl p-6 mb-8 text-white" aria-label="이번 시즌 정산">
      <h2 className="text-sm font-semibold text-white/90 mb-4">이번 시즌 · {finance.season}시즌</h2>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-5 items-end">
        <div>
          <p className="text-sm text-white/80">수익</p>
          <p className="text-2xl md:text-3xl font-bold mt-1">{finance.profit.toLocaleString()}원</p>
        </div>
        <div>
          <p className="text-sm text-white/80">송금예정액</p>
          <p className="text-2xl md:text-3xl font-bold mt-1">{finance.scheduledAmount.toLocaleString()}원</p>
        </div>
        <div>
          <p className="text-sm text-white/80">송금액</p>
          <p className="text-2xl md:text-3xl font-bold mt-1">{finance.remittedAmount.toLocaleString()}원</p>
        </div>
        <button type="button" onClick={() => { setAmount(String(finance.remittedAmount)); setError(''); setEditing(true) }}
          className="justify-self-start lg:justify-self-end px-4 py-2 bg-white/20 hover:bg-white/30 rounded-lg text-sm font-medium transition-colors">
          송금액 수정
        </button>
      </div>
      <div className="mt-5 flex flex-wrap gap-x-6 gap-y-1 border-t border-white/30 pt-4 text-sm">
        <span>10kg <strong className="ml-1 text-base">{finance.tenKgBoxes.toLocaleString()}박스</strong> · 수익 {finance.tenKgProfit.toLocaleString()}원</span>
        <span>5kg <strong className="ml-1 text-base">{finance.fiveKgBoxes.toLocaleString()}박스</strong> · 수익 {finance.fiveKgProfit.toLocaleString()}원</span>
      </div>
      {editing && <form onSubmit={(event) => { event.preventDefault(); void save() }} className="mt-5 rounded-lg bg-white p-4 text-gray-900 max-w-md">
        <label htmlFor="remitted-amount" className="block text-sm font-semibold">실제 송금한 누적 금액 (원)</label>
        <p className="text-xs text-gray-500 mt-1">이번 시즌에 실제로 송금한 금액의 합계를 입력하세요.</p>
        <input id="remitted-amount" type="number" inputMode="numeric" min="0" max="2147483647" step="1" required
          value={amount} onChange={(event) => setAmount(event.target.value)}
          className="mt-3 w-full rounded-lg border border-gray-300 px-3 py-2" />
        {error && <p className="mt-2 text-sm text-red-600" role="alert">{error}</p>}
        <div className="mt-3 flex gap-2">
          <button type="submit" disabled={busy} className="rounded-lg bg-orange-500 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">{busy ? '저장 중...' : '저장'}</button>
          <button type="button" disabled={busy} onClick={() => setEditing(false)} className="rounded-lg bg-gray-100 px-4 py-2 text-sm">취소</button>
        </div>
      </form>}
    </section>
  )
}
