import { NextResponse, type NextRequest } from "next/server";
import { getPreviousWeight } from "@/lib/services/daily-log-service";

export const dynamic = "force-dynamic";

/**
 * 체중 입력 시 기본값(직전 기록 체중). 입력 탭이 가진 최근 30일 밖의 날짜용 읽기 경로
 * (Server Action 직렬 큐를 피하려고 Route Handler — 근거는 app/api/daily-log/route.ts 참고).
 *
 * GET ?date=YYYY-MM-DD → { weight: number | null }
 */
export async function GET(request: NextRequest) {
  const date = request.nextUrl.searchParams.get("date") ?? "";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    return NextResponse.json({ error: "bad date" }, { status: 400 });
  }
  try {
    return NextResponse.json({ weight: await getPreviousWeight(date) });
  } catch {
    return NextResponse.json({ error: "failed" }, { status: 500 });
  }
}
