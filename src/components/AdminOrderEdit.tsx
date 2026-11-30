'use client'

import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useRouter } from 'next/navigation'
import { formatPrice } from '@/lib/utils'

type Item = {
  id: string; quantity: number; unitPrice: number; shippedAt: Date | string | null
  recipientName: string; recipientPhone: string; recipientAddressBase: string; recipientAddressDetail: string | null
  product: { name: string }
}
type Order = {
  id: string; status: string; updatedAt: Date | string; totalAmount: number; shippingFee: number
  buyerName: string | null; buyerPhone: string | null; paidAt: Date | string | null
  user: { name: string | null; phone: string | null }; items: Item[]
}

export function AdminOrderEdit({ order }: { order: Order }) {
  const [open, setOpen] = useState(false)
  const [saved, setSaved] = useState(false)
  if (order.status === 'CANCELED') return null
  return <div className="mt-2">
    <button type="button" onClick={() => { setSaved(false); setOpen(true) }} className="rounded-lg border border-orange-300 px-3 py-1.5 text-xs font-semibold text-orange-700 hover:bg-orange-50">주문정보 수정</button>
    {saved && <p role="status" className="mt-1 text-xs text-green-700">주문정보를 저장했습니다.</p>}
    {open && createPortal(<Editor order={order} close={(success = false) => { setOpen(false); setSaved(success) }} />, document.body)}
  </div>
}

function Editor({ order, close }: { order: Order; close: (success?: boolean) => void }) {
  const router = useRouter()
  const dialog = useRef<HTMLDialogElement>(null)
  const [buyerName, setBuyerName] = useState(order.buyerName ?? order.user.name ?? '')
  const [buyerPhone, setBuyerPhone] = useState(order.buyerPhone ?? order.user.phone ?? '')
  const [items, setItems] = useState(order.items.map(i => ({ ...i, recipientAddressDetail: i.recipientAddressDetail ?? '' })))
  const [confirmedAdjustment, setConfirmedAdjustment] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [complimentary, setComplimentary] = useState<{ shippingFee: number; canRevoke: boolean } | null>(null)
  const [giftLoading, setGiftLoading] = useState(order.totalAmount === 0)
  const [giftError, setGiftError] = useState('')
  const [giftRetry, setGiftRetry] = useState(0)
  const [revokeComplimentary, setRevokeComplimentary] = useState(false)
  useEffect(() => { dialog.current?.showModal() }, [])
  useEffect(() => {
    if (order.totalAmount !== 0) return
    const controller = new AbortController()
    setGiftLoading(true); setGiftError('')
    fetch(`/api/admin/orders/${order.id}/edit`, { signal: controller.signal, cache: 'no-store' })
      .then(async response => { if (!response.ok) throw new Error(); return response.json() })
      .then(data => setComplimentary(data.complimentary))
      .catch(() => { if (!controller.signal.aborted) setGiftError('증정 정보를 불러오지 못했습니다.') })
      .finally(() => { if (!controller.signal.aborted) setGiftLoading(false) })
    return () => controller.abort()
  }, [order.id, order.totalAmount, giftRetry])
  const total = revokeComplimentary && complimentary
    ? items.reduce((sum, item) => sum + item.quantity * item.unitPrice, complimentary.shippingFee)
    : order.totalAmount === 0 ? 0 : order.totalAmount + items.reduce((sum, item, idx) => sum + (item.quantity - order.items[idx].quantity) * item.unitPrice, 0)
  const needsConfirmation = !revokeComplimentary && !!order.paidAt && total !== order.totalAmount
  const inputClass = 'mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm disabled:bg-gray-100'
  function update(index: number, field: string, value: string | number) {
    setItems(previous => previous.map((item, idx) => idx === index ? { ...item, [field]: value } : item))
    setConfirmedAdjustment(false)
  }
  return <dialog ref={dialog} aria-labelledby="edit-order-title" onCancel={event => { event.preventDefault(); if (!busy) close() }} className="m-auto w-[calc(100%-2rem)] max-w-2xl max-h-[90dvh] overflow-y-auto rounded-xl p-0 shadow-xl backdrop:bg-black/40">
    <form className="space-y-5 p-5" onSubmit={async event => {
      event.preventDefault(); setBusy(true); setError('')
      try {
        const response = await fetch(`/api/admin/orders/${order.id}/edit`, {
          method: 'PATCH', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ buyerName, buyerPhone, items, expectedUpdatedAt: new Date(order.updatedAt).toISOString(), confirmedAdjustment, revokeComplimentary }),
        })
        const data = await response.json()
        if (!response.ok) { setError(data.error || '저장에 실패했습니다.'); return }
        router.refresh(); close(true)
      } catch { setError('네트워크 오류로 저장하지 못했습니다. 다시 시도해주세요.') } finally { setBusy(false) }
    }}>
      <h2 id="edit-order-title" className="text-lg font-bold">주문정보 수정</h2>
      <p className="text-sm text-gray-600">이 주문에만 반영됩니다. 회원 정보는 변경되지 않습니다.</p>
      <fieldset disabled={busy} className="space-y-5">
        {giftLoading && <p role="status" className="text-sm text-gray-500">증정 여부 확인 중...</p>}
        {giftError && <p role="alert" className="text-sm text-red-600">{giftError} <button type="button" onClick={() => setGiftRetry(n => n + 1)} className="underline">다시 시도</button></p>}
        {complimentary && <div className="space-y-2 rounded-lg border border-orange-200 p-3 text-sm">
          <p className="font-semibold">관리자 증정 주문</p>
          {complimentary.canRevoke ? <>
            <label className="flex items-center gap-2"><input type="checkbox" checked={revokeComplimentary} onChange={e => { setRevokeComplimentary(e.target.checked); setConfirmedAdjustment(false) }} />증정 해제 후 일반 주문으로 변경</label>
            {revokeComplimentary && <p className="text-amber-800">저장하면 현재 수량과 주문 당시 단가, 증정 전 배송비 {formatPrice(complimentary.shippingFee)}로 금액을 복원하고 입금 대기로 변경합니다. 실제 입금을 확인한 뒤 입금완료 처리해주세요.</p>}
          </> : <p className="text-gray-600">발송된 주문은 증정을 해제할 수 없습니다.</p>}
        </div>}
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="text-sm">주문자명<input autoFocus required maxLength={100} value={buyerName} onChange={e => setBuyerName(e.target.value)} className={inputClass} /></label>
          <label className="text-sm">주문자 전화번호<input type="tel" required maxLength={30} value={buyerPhone} onChange={e => setBuyerPhone(e.target.value)} className={inputClass} /></label>
        </div>
        {items.map((item, idx) => <fieldset key={item.id} className="space-y-3 border-t border-gray-200 pt-3">
          <legend className="px-1 text-sm font-semibold">{idx + 1}. {item.product.name}</legend>
          <label className="block text-sm">수량<input type="number" required min={1} max={9999} step={1} disabled={!!item.shippedAt || order.status === 'DELIVERED'} value={Number.isNaN(item.quantity) ? '' : item.quantity} onChange={e => update(idx, 'quantity', e.target.valueAsNumber)} className={inputClass} /></label>
          {item.shippedAt && <p className="text-xs text-amber-700">발송된 상품의 수량은 변경할 수 없습니다. 주소 수정은 이미 접수된 택배에 반영되지 않으므로 택배사에 별도로 연락해주세요.</p>}
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="text-sm">수령인<input required maxLength={100} value={item.recipientName} onChange={e => update(idx, 'recipientName', e.target.value)} className={inputClass} /></label>
            <label className="text-sm">수령인 전화번호<input type="tel" required maxLength={30} value={item.recipientPhone} onChange={e => update(idx, 'recipientPhone', e.target.value)} className={inputClass} /></label>
          </div>
          <label className="block text-sm">기본 주소<input required maxLength={300} value={item.recipientAddressBase} onChange={e => update(idx, 'recipientAddressBase', e.target.value)} className={inputClass} /></label>
          <label className="block text-sm">상세 주소<input maxLength={300} value={item.recipientAddressDetail} onChange={e => update(idx, 'recipientAddressDetail', e.target.value)} className={inputClass} /></label>
        </fieldset>)}
        <div className="rounded-lg bg-orange-50 p-3 text-sm">
          <p>주문 금액: {formatPrice(order.totalAmount)} → <strong>{Number.isFinite(total) ? formatPrice(total) : '수량을 입력해주세요'}</strong></p>
          <p className="mt-1 text-xs text-gray-600">주문 당시 단가와 배송비를 유지하며 수량 차이만큼 재고를 조정합니다. 증정을 유지하면 금액은 0원입니다.</p>
        </div>
        {needsConfirmation && <label className="flex items-start gap-2 text-sm text-amber-800"><input type="checkbox" required checked={confirmedAdjustment} onChange={e => setConfirmedAdjustment(e.target.checked)} className="mt-1" />금액 차이 {formatPrice(Math.abs(total - order.totalAmount))}의 {total > order.totalAmount ? '추가 입금' : '환불'}을 별도로 확인하고 처리하겠습니다. 저장 시 자동 입금·환불은 실행되지 않습니다.</label>}
      </fieldset>
      {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
      <div className="flex justify-end gap-2">
        <button type="button" disabled={busy} onClick={() => close()} className="rounded-lg border px-4 py-2 text-sm">취소</button>
        <button type="submit" disabled={busy || (needsConfirmation && !confirmedAdjustment)} className="rounded-lg bg-orange-500 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">{busy ? '저장 중...' : '저장'}</button>
      </div>
    </form>
  </dialog>
}
