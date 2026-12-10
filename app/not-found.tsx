import Link from "next/link";

export default function NotFound() {
  return (
    <div className="min-h-dvh flex items-center justify-center px-6">
      <div className="w-full max-w-sm text-center">
        <p className="text-sm font-semibold text-navy">404</p>
        <h1 className="mt-2 text-xl font-bold">없는 페이지예요</h1>
        <p className="mt-2 text-sm text-muted-foreground">주소가 바뀌었거나 잘못 입력됐을 수 있어요.</p>
        <Link
          href="/home"
          className="mt-6 inline-flex h-11 px-6 rounded-xl bg-navy text-white text-sm font-semibold items-center justify-center"
        >
          앱으로 가기
        </Link>
      </div>
    </div>
  );
}
