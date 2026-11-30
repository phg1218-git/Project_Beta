import { INQUIRY_STATUS_LABEL } from '@/lib/inquiry'

export function InquiryStatusBadge({ status }: { status: 'OPEN' | 'ANSWERED' }) {
  const className = status === 'ANSWERED' ? 'bg-green-100 text-green-700' : 'bg-yellow-100 text-yellow-700'
  return (
    <span className={`inline-block shrink-0 px-2 py-0.5 rounded-full text-xs font-medium ${className}`}>
      {INQUIRY_STATUS_LABEL[status]}
    </span>
  )
}
