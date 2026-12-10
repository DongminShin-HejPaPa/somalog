/**
 * PostgREST 는 한 번에 최대 1,000행만 돌려준다 (Supabase 기본 max-rows).
 * 집계용으로 전부 읽어야 하는 관리자 화면은 이 함수로 1,000행씩 끝까지 이어 읽는다.
 * page(from, to) 는 순서가 고정된(.order 를 건) 쿼리에 .range(from, to) 를 붙여 돌려줘야 한다.
 */
export const PAGE_SIZE = 1000;

export async function fetchAllRows<T>(
  page: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: unknown }>
): Promise<T[]> {
  const out: T[] = [];
  for (let from = 0; ; from += PAGE_SIZE) {
    const { data, error } = await page(from, from + PAGE_SIZE - 1);
    if (error) throw error;
    const rows = data ?? [];
    out.push(...rows);
    if (rows.length < PAGE_SIZE) return out;
  }
}
