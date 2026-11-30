// 1:1 문의 입력 검증 — 회원 작성·관리자 답변 공통
export const INQUIRY_TITLE_MAX = 100
export const INQUIRY_CONTENT_MAX = 2000
export const INQUIRY_ANSWER_MAX = 2000

export type InquiryInput = { title: string; content: string }

export function parseInquiryInput(body: unknown): { ok: true; value: InquiryInput } | { ok: false; error: string } {
  const b = (body ?? {}) as Record<string, unknown>
  if (typeof b.title !== 'string' || typeof b.content !== 'string') {
    return { ok: false, error: '제목과 내용을 입력해주세요.' }
  }
  const title = b.title.trim()
  const content = b.content.trim()
  if (!title) return { ok: false, error: '제목을 입력해주세요.' }
  if (title.length > INQUIRY_TITLE_MAX) return { ok: false, error: `제목은 ${INQUIRY_TITLE_MAX}자 이내로 입력해주세요.` }
  if (!content) return { ok: false, error: '문의 내용을 입력해주세요.' }
  if (content.length > INQUIRY_CONTENT_MAX) return { ok: false, error: `내용은 ${INQUIRY_CONTENT_MAX.toLocaleString()}자 이내로 입력해주세요.` }
  return { ok: true, value: { title, content } }
}

export function parseInquiryAnswer(body: unknown): { ok: true; value: string } | { ok: false; error: string } {
  const b = (body ?? {}) as Record<string, unknown>
  if (typeof b.answer !== 'string' || !b.answer.trim()) return { ok: false, error: '답변 내용을 입력해주세요.' }
  const answer = b.answer.trim()
  if (answer.length > INQUIRY_ANSWER_MAX) return { ok: false, error: `답변은 ${INQUIRY_ANSWER_MAX.toLocaleString()}자 이내로 입력해주세요.` }
  return { ok: true, value: answer }
}

export const INQUIRY_STATUS_LABEL: Record<'OPEN' | 'ANSWERED', string> = {
  OPEN: '답변 대기',
  ANSWERED: '답변 완료',
}

export function formatInquiryDateTime(date: Date | string) {
  return new Date(date).toLocaleString('ko-KR', { timeZone: 'Asia/Seoul', dateStyle: 'medium', timeStyle: 'short' })
}
