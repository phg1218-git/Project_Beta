export function getTrackingUrl(carrier: string | null, trackingNumber: string | null): string {
  if (!carrier || !trackingNumber) return '#'
  const number = encodeURIComponent(trackingNumber)
  const carrierUrls: Record<string, string> = {
    'CJ대한통운': `https://www.cjlogistics.com/ko/tool/parcel/tracking?gnbInvcNo=${number}`,
    '한진택배': `https://www.hanjin.com/kor/CMS/DeliveryMgr/WaybillResult.do?mCode=MN038&schLang=KR&wblnum=${number}`,
    '롯데택배': `https://www.lotteglogis.com/home/reservation/tracking/linkView?InvNo=${number}`,
    '우체국택배': `https://service.epost.go.kr/trace.RetrieveDomRi498TraceList.comm?sid1=${number}`,
    '로젠택배': `https://www.ilogen.com/web/personal/trace/${number}`,
  }
  return carrierUrls[carrier] || `https://search.naver.com/search.naver?query=${encodeURIComponent(`${carrier} ${trackingNumber}`)}`
}
