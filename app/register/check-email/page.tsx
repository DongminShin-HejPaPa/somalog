import Link from "next/link";
import { Mail } from "lucide-react";
import { ResendForm } from "./resend-form";

export default async function CheckEmailPage({
  searchParams,
}: {
  searchParams: Promise<{ email?: string }>;
}) {
  const { email } = await searchParams;

  return (
    <div className="min-h-screen flex items-center justify-center bg-background px-4 py-10">
      <div className="w-full max-w-sm text-center space-y-6 break-keep">
        {/* 아이콘 */}
        <div className="flex justify-center">
          <div className="w-20 h-20 rounded-full bg-navy/10 flex items-center justify-center">
            <Mail className="w-10 h-10 text-navy" />
          </div>
        </div>

        {/* 제목 */}
        <div className="space-y-2">
          <h1 className="text-2xl font-bold text-foreground">메일함을 확인해주세요</h1>
          <p className="text-sm text-muted-foreground leading-relaxed">
            {email ? (
              <>
                <span className="font-medium text-foreground break-all">{email}</span>
                <br />
                으로 인증 메일을 보냈어요.
              </>
            ) : (
              "가입하신 이메일로 인증 메일을 보냈어요."
            )}
          </p>
        </div>

        {/* 안내 */}
        <ol className="bg-secondary rounded-2xl p-5 text-left space-y-3">
          <li className="flex items-start gap-3">
            <span className="text-sm font-semibold text-navy mt-px">1</span>
            <p className="text-sm text-muted-foreground">
              받은 메일함에서 <span className="font-medium text-foreground">Soma Log</span> 인증 메일을 열어주세요.
              몇 분이 지나도 없으면 스팸함·프로모션함도 확인해주세요.
            </p>
          </li>
          <li className="flex items-start gap-3">
            <span className="text-sm font-semibold text-navy mt-px">2</span>
            <p className="text-sm text-muted-foreground">
              메일의 <span className="font-medium text-foreground">인증 링크</span>를 누르면 바로 첫 설정 화면으로 이어져요.
            </p>
          </li>
          <li className="flex items-start gap-3">
            <span className="text-sm font-semibold text-navy mt-px">3</span>
            <p className="text-sm text-muted-foreground">
              다른 기기에서 링크를 열었다면, 인증만 끝난 상태예요. 여기서 로그인하면 돼요.
            </p>
          </li>
        </ol>

        {/* 버튼 */}
        <div className="space-y-3 pt-2">
          <Link
            href="/login"
            className="flex items-center justify-center w-full py-3.5 rounded-2xl bg-navy text-white text-sm font-semibold min-h-[48px] hover:bg-navy/90 transition-colors"
          >
            로그인하러 가기
          </Link>
          {email ? (
            <ResendForm email={email} />
          ) : (
            <p className="text-xs text-muted-foreground">
              메일이 오지 않았다면{" "}
              <Link href="/register" className="text-navy font-medium underline underline-offset-2">
                가입 화면
              </Link>
              에서 주소를 다시 확인해주세요.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
