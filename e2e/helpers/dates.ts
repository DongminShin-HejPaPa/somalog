/** 앱은 한국 날짜(KST) 기준이다. CI 는 UTC 라 toISOString() 날짜는 KST 9시 전후로 하루 어긋난다. */
export function kstDate(offsetDays = 0): string {
  return new Date(Date.now() + 9 * 3600_000 + offsetDays * 86_400_000).toISOString().slice(0, 10);
}
