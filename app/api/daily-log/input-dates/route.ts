import { NextResponse, type NextRequest } from "next/server";
import { getInputDates } from "@/lib/services/daily-log-service";

export const dynamic = "force-dynamic";

/**
 * 입력 탭 달력의 "입력한 날" 표시용 읽기 경로 (Server Action 직렬 큐를 피하려고 Route Handler —
 * 근거는 app/api/daily-log/route.ts 참고).
 *
 * GET ?from=YYYY-MM-DD → { dates: string[] }
 */
export async function GET(request: NextRequest) {
  const from = request.nextUrl.searchParams.get("from") ?? "";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(from)) {
    return NextResponse.json({ error: "bad from" }, { status: 400 });
  }
  try {
    return NextResponse.json({ dates: await getInputDates(from) });
  } catch {
    return NextResponse.json({ error: "failed" }, { status: 500 });
  }
}
