import type { Metadata } from "next";
import Link from "next/link";
import { CONTACT_EMAIL, SITE_NAME } from "@/lib/site";
import { LegalList, LegalPage, LegalSection, LegalTable } from "@/components/legal/legal-layout";

export const metadata: Metadata = {
  title: `개인정보처리방침 | ${SITE_NAME}`,
  description: `${SITE_NAME} 개인정보처리방침`,
};

const EFFECTIVE_DATE = "2026년 12월 10일";
const PREVIOUS_DATE = "2026년 4월 17일";

export default function PrivacyPage() {
  const mail = (
    <a href={`mailto:${CONTACT_EMAIL}`} className="text-navy underline underline-offset-2">
      {CONTACT_EMAIL}
    </a>
  );

  return (
    <LegalPage
      title="개인정보처리방침"
      effectiveDate={EFFECTIVE_DATE}
      intro={
        <p>
          {SITE_NAME}(이하 &ldquo;서비스&rdquo;)는 「개인정보 보호법」 제30조에 따라 이용자의 개인정보를 어떻게
          처리하는지 알리고, 관련 고충을 신속하게 처리하기 위해 이 방침을 공개합니다. 서비스는 1인 운영자가 무료로
          제공하는 다이어트 기록 서비스입니다.
        </p>
      }
    >
      <LegalSection title="1. 처리하는 개인정보 항목">
        <LegalTable
          head={["구분", "항목", "수집 시점"]}
          rows={[
            ["계정 (필수)", "이메일 주소, 비밀번호(단방향 암호화해 저장), 이름 또는 닉네임", "회원가입"],
            [
              "건강정보 (필수, 민감정보)",
              "체중, 식단(아침·점심·저녁·야식), 음주 여부, 운동, 수분 섭취량, 메모, 이용자가 만든 맞춤 기록 항목",
              "이용자가 직접 입력할 때",
            ],
            [
              "신체·목표 정보",
              "키, 성별, 시작·목표 체중, 다이어트 기간, 생활 습관 설정 / 생년월일(선택)",
              "첫 설정·설정 변경",
            ],
            ["서비스가 만드는 정보", "AI 코치 피드백·하루평가, 달성 기록, 3일 평균 등 계산값", "기록·마감할 때"],
            [
              "자동 수집",
              "최근 접속 시각, AI 기능 이용 기록(기능 종류·처리량·시각), 접속 IP·브라우저 정보가 담긴 서버 로그",
              "서비스 이용 중",
            ],
            ["공지 댓글 (선택)", "댓글 작성자가 입력한 이름과 내용", "댓글을 쓸 때"],
          ]}
        />
      </LegalSection>

      <LegalSection title="2. 처리 목적">
        <LegalList
          items={[
            "회원 식별, 로그인, 비밀번호 재설정 등 계정 관리",
            "기록 저장과 그래프·통계 제공, 목표 진행률 계산",
            "AI 코치 기능 — 입력한 기록에 대한 피드백, 하루평가, 한마디 생성",
            "공지 전달, 문의 응대, 장애 대응과 부정 이용 방지",
          ]}
        />
        <p>위 목적 외로 이용하거나 광고·마케팅에 쓰지 않습니다.</p>
      </LegalSection>

      <LegalSection id="health" title="3. 건강정보(민감정보)의 처리">
        <p>
          체중·식단·운동 등은 「개인정보 보호법」 제23조의 건강에 관한 정보에 해당할 수 있어, 회원가입 때 다른 동의와
          구분해 별도로 동의를 받습니다.
        </p>
        <LegalList
          items={[
            "처리 목적: 기록 저장, 그래프·통계 제공, AI 코치 피드백 생성",
            "처리 항목: 1번 표의 '건강정보'",
            "보유 기간: 회원 탈퇴 시까지 (탈퇴 즉시 삭제)",
            "동의를 거부할 수 있으나, 이 정보 없이는 기록 서비스를 제공할 수 없어 가입이 제한됩니다.",
          ]}
        />
      </LegalSection>

      <LegalSection title="4. 보유 및 이용 기간">
        <LegalList
          items={[
            "계정·기록: 회원 탈퇴 시까지. 탈퇴하면 지체 없이 삭제합니다.",
            "AI 기능 이용 기록: 생성 후 180일이 지나면 자동 삭제합니다.",
            "서버 접속 로그: 인프라 제공사의 보관 정책에 따라 짧은 기간(최대 30일) 보관된 뒤 삭제됩니다.",
          ]}
        />
      </LegalSection>

      <LegalSection title="5. 처리 위탁 및 국외 이전">
        <p>
          서비스는 운영에 필요한 아래 업무를 해외 사업자에게 맡기고 있으며, 이에 따라 개인정보가 국외로 이전됩니다.
          이전은 서비스를 이용할 때마다 암호화된 네트워크(HTTPS)로 이루어집니다. 국외 이전을 원하지 않으면 회원 탈퇴로
          거부할 수 있으나, 이 경우 서비스를 이용할 수 없습니다.
        </p>
        <LegalTable
          head={["받는 자 (국가)", "맡기는 업무", "이전 항목", "보유 기간"]}
          rows={[
            [
              "Supabase Inc. (미국 법인 / 데이터는 일본 도쿄 리전에 저장)",
              "데이터베이스, 로그인·인증, 인증·비밀번호 재설정 메일 발송",
              "1번 표의 모든 항목",
              "회원 탈퇴 시까지",
            ],
            [
              "Vercel Inc. (미국 / 서버는 서울 리전에서 실행)",
              "웹 서비스 호스팅, 요청 처리",
              "요청을 처리하는 동안의 정보, 접속 로그",
              "처리 즉시 (로그는 최대 30일)",
            ],
            [
              "OpenRouter Inc. (미국)",
              "AI 요청 중계",
              "그날 기록·목표·코치 스타일 등 코칭에 필요한 값 (이메일·이름 제외)",
              "답변 생성 후 서비스가 따로 보관을 요청하지 않음 (제공사 정책에 따름)",
            ],
            [
              "Google LLC (미국)",
              "AI 답변 생성 (Gemini 모델, OpenRouter 를 거쳐 전달)",
              "위와 같음",
              "위와 같음",
            ],
          ]}
        />
        <p>인증 메일 발송에 별도 메일 발송 서비스를 쓰는 경우, 그 서비스에는 받는 사람의 이메일 주소만 전달됩니다.</p>
      </LegalSection>

      <LegalSection title="6. 제3자 제공">
        <p>
          서비스는 이용자의 개인정보를 제3자에게 제공하지 않습니다. 다만 이용자가 설정의 &lsquo;AI 비서 연결&rsquo;에서
          직접 API 키를 만들어 외부 AI 서비스(예: ChatGPT, Claude)에 건넨 경우, 그 서비스가 이용자의 지시에 따라 기록을
          읽고 쓰게 되며 그 서비스에서의 처리는 해당 사업자의 정책을 따릅니다. 키는 설정에서 언제든 지워 접근을 끊을 수
          있습니다.
        </p>
      </LegalSection>

      <LegalSection title="7. 다른 이용자에게 보이는 정보">
        <p>
          기록과 설정은 본인만 볼 수 있습니다. 다만 공지사항에 단 댓글(작성자가 입력한 이름과 내용)은 로그인한 다른
          이용자에게도 보입니다. 댓글 이름에는 실명 대신 닉네임을 쓰는 것을 권장합니다.
        </p>
      </LegalSection>

      <LegalSection title="8. 운영자의 열람">
        <p>
          운영자는 장애 대응, 문의 처리, 부정 이용 확인 등 운영에 필요한 범위에서만 관리 화면을 통해 계정 정보와 기록
          요약을 확인할 수 있습니다. 그 밖의 목적으로 열람하지 않습니다.
        </p>
      </LegalSection>

      <LegalSection title="9. 파기 절차 및 방법">
        <p>
          설정 → 계정 삭제를 누르면 계정과 기록, AI 피드백, 댓글, API 키 등 모든 정보가 데이터베이스에서 즉시 삭제되며
          복구할 수 없습니다. 이 기기에 저장해 둔 화면 사본(브라우저 저장소)도 함께 지웁니다.
        </p>
      </LegalSection>

      <LegalSection title="10. 이용자의 권리와 행사 방법">
        <p>이용자는 언제든 다음 권리를 행사할 수 있습니다.</p>
        <LegalList
          items={[
            "열람·정정: 앱에서 기록과 설정을 직접 보고 고칠 수 있습니다.",
            "삭제: 기록을 개별 삭제하거나, 계정 삭제로 전부 지울 수 있습니다.",
            "처리 정지·동의 철회: 계정 삭제 또는 문의 메일로 요청할 수 있습니다.",
          ]}
        />
        <p>메일로 요청하시면 본인 확인 후 10일 이내에 처리 결과를 알려 드립니다. 문의: {mail}</p>
      </LegalSection>

      <LegalSection title="11. 안전성 확보 조치">
        <LegalList
          items={[
            "모든 통신은 HTTPS 로 암호화됩니다.",
            "비밀번호는 복호화할 수 없는 방식으로 암호화해 저장합니다.",
            "데이터베이스 단에서 계정별 접근 제어(행 수준 보안)를 적용해, 로그인한 본인의 기록만 읽고 쓸 수 있습니다.",
            "AI 비서용 API 키는 원문을 저장하지 않고 해시값만 보관합니다.",
            "관리 기능은 관리자 계정만 쓸 수 있고, 서버 비밀 키는 서버에만 둡니다.",
          ]}
        />
      </LegalSection>

      <LegalSection title="12. 쿠키와 기기 저장소">
        <p>
          로그인 상태를 유지하기 위한 쿠키와, 화면을 빠르게 띄우기 위한 브라우저 저장소(최근 기록·설정의 사본)를
          사용합니다. 로그아웃하거나 계정을 삭제하면 이 기기의 사본은 지워집니다. 광고·행동 분석용 쿠키는 쓰지 않습니다.
        </p>
      </LegalSection>

      <LegalSection title="13. 만 14세 미만 아동">
        <p>서비스는 만 14세 미만 아동의 가입을 받지 않으며, 이를 알게 된 경우 해당 계정과 정보를 지체 없이 삭제합니다.</p>
      </LegalSection>

      <LegalSection title="14. 개인정보 보호책임자">
        <LegalTable head={["구분", "내용"]} rows={[["직책", "서비스 운영자 (1인 운영)"], ["연락처", mail]]} />
        <p>개인정보 침해에 대한 신고나 상담이 필요하면 아래 기관에 문의할 수 있습니다.</p>
        <LegalList
          items={[
            "개인정보침해신고센터: privacy.kisa.or.kr / 국번 없이 118",
            "개인정보분쟁조정위원회: kopico.go.kr / 1833-6972",
            "대검찰청 사이버수사과: spo.go.kr / 국번 없이 1301",
            "경찰청 사이버수사국: ecrm.police.go.kr / 국번 없이 182",
          ]}
        />
      </LegalSection>

      <LegalSection title="15. 방침의 변경">
        <p>
          이 방침은 {EFFECTIVE_DATE}부터 적용됩니다. 내용이 바뀌면 시행 7일 전(이용자에게 불리한 변경은 30일 전)부터 앱
          공지사항으로 알립니다. 이전 방침 시행일: {PREVIOUS_DATE}.
        </p>
        <p>
          <Link href="/terms" className="text-navy underline underline-offset-2">
            이용약관 보기
          </Link>
        </p>
      </LegalSection>
    </LegalPage>
  );
}
