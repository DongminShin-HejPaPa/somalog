import type { Metadata } from "next";
import Link from "next/link";
import { CONTACT_EMAIL, SITE_NAME } from "@/lib/site";
import { LegalList, LegalPage, LegalSection } from "@/components/legal/legal-layout";

export const metadata: Metadata = {
  title: `이용약관 | ${SITE_NAME}`,
  description: `${SITE_NAME} 이용약관`,
};

const EFFECTIVE_DATE = "2026년 12월 10일";

export default function TermsPage() {
  return (
    <LegalPage title="이용약관" effectiveDate={EFFECTIVE_DATE}>
      <LegalSection title="제1조 (목적)">
        <p>
          이 약관은 {SITE_NAME}(이하 &ldquo;서비스&rdquo;)가 제공하는 AI 코치 기반 다이어트 기록 서비스의 이용 조건과
          절차, 서비스와 이용자의 권리·의무를 정합니다.
        </p>
      </LegalSection>

      <LegalSection title="제2조 (서비스의 성격)">
        <LegalList
          items={[
            "서비스는 1인 운영자가 무료로 제공하는 베타 서비스입니다.",
            "기능은 예고 없이 개선·변경될 수 있으며, 서비스를 종료하는 경우 30일 전에 앱 공지사항으로 알리고 그 기간 동안 기록을 확인할 수 있게 합니다.",
          ]}
        />
      </LegalSection>

      <LegalSection title="제3조 (이용 자격과 계정)">
        <LegalList
          items={[
            "만 14세 이상이면 누구나 가입할 수 있습니다. 만 14세 미만은 가입할 수 없습니다.",
            "가입은 본인이 받을 수 있는 이메일로 하며, 이메일 인증을 마쳐야 이용할 수 있습니다.",
            "비밀번호와 AI 비서용 API 키는 본인이 관리합니다. 유출이 의심되면 즉시 비밀번호를 바꾸고 키를 지워 주세요.",
            "다른 사람의 정보로 가입하거나 계정을 다른 사람과 함께 쓰는 것은 금지합니다.",
          ]}
        />
      </LegalSection>

      <LegalSection title="제4조 (AI 코치와 건강 정보에 관한 안내)">
        <p>
          서비스의 AI 코치 피드백, 하루평가, 체성분·대사량 추정치는 입력한 기록을 바탕으로 자동 생성되는{" "}
          <strong className="text-foreground">참고용 정보</strong>이며, 의학적 진단·치료나 전문 영양 상담을 대신하지
          않습니다. AI 는 사실과 다르거나 상황에 맞지 않는 말을 할 수 있습니다.
        </p>
        <LegalList
          items={[
            "질환이 있거나 약을 복용 중인 경우, 임신·수유 중인 경우, 섭식 장애를 겪었거나 겪고 있는 경우에는 의사 등 전문가와 상담한 뒤 이용해 주세요.",
            "급격한 체중 변화나 몸의 이상이 느껴지면 기록을 멈추고 의료기관을 찾아 주세요.",
            "AI 의 제안을 따를지는 이용자가 판단하며, 그에 따른 결과에 대해 서비스는 고의 또는 중대한 과실이 없는 한 책임을 지지 않습니다.",
          ]}
        />
      </LegalSection>

      <LegalSection title="제5조 (게시물)">
        <p>
          공지사항 댓글은 다른 이용자에게 보입니다. 다음과 같은 댓글은 운영자가 알림 없이 삭제할 수 있고, 반복되면 이용을
          제한할 수 있습니다.
        </p>
        <LegalList
          items={[
            "욕설·비방, 다른 사람의 명예나 권리를 침해하는 내용",
            "광고·홍보, 같은 내용의 반복 게시",
            "본인 또는 다른 사람의 연락처 등 개인정보",
          ]}
        />
      </LegalSection>

      <LegalSection title="제6조 (AI 비서 연결 — API)">
        <LegalList
          items={[
            "이용자는 설정에서 API 키를 만들어 본인이 쓰는 AI 비서가 자신의 기록을 읽고 쓰게 할 수 있습니다.",
            "키로 이루어진 기록 변경은 이용자 본인이 한 것으로 봅니다. 키를 건넨 외부 서비스에서의 정보 처리는 그 서비스의 정책을 따릅니다.",
            "서비스 운영에 지장을 줄 만큼 과도하게 호출하는 경우 키 사용을 제한하거나 지울 수 있습니다.",
          ]}
        />
      </LegalSection>

      <LegalSection title="제7조 (금지 행위)">
        <LegalList
          items={[
            "서비스를 무단으로 크롤링하거나, 비정상적인 방법으로 대량 요청을 보내는 행위",
            "다른 이용자의 계정이나 기록에 접근하려는 시도, 보안 취약점을 악용하는 행위",
            "서비스를 법령에 어긋나는 목적으로 이용하는 행위",
          ]}
        />
        <p>
          보안 취약점을 발견하셨다면 악용하지 마시고{" "}
          <a href={`mailto:${CONTACT_EMAIL}`} className="text-navy underline underline-offset-2">
            {CONTACT_EMAIL}
          </a>
          로 알려 주세요.
        </p>
      </LegalSection>

      <LegalSection title="제8조 (이용 제한과 탈퇴)">
        <LegalList
          items={[
            "이 약관을 어기면 운영자는 이용을 일시 정지하거나 계정을 삭제할 수 있습니다. 중대한 위반이 아니면 먼저 메일로 알립니다.",
            "이용자는 언제든 설정 → 계정 삭제로 탈퇴할 수 있고, 계정과 모든 기록은 즉시 삭제되어 복구할 수 없습니다.",
          ]}
        />
      </LegalSection>

      <LegalSection title="제9조 (책임의 한계)">
        <p>
          서비스는 무료로 제공되며, 운영자는 기록이 안전하게 보관되도록 노력합니다. 다만 천재지변, 인프라 제공사의 장애
          등 운영자가 통제할 수 없는 사유로 생긴 서비스 중단이나 기록 손실에 대해서는 고의 또는 중대한 과실이 없는 한 책임을
          지지 않습니다.
        </p>
      </LegalSection>

      <LegalSection title="제10조 (약관의 변경)">
        <p>
          약관을 바꿀 때는 시행 7일 전(이용자에게 불리한 변경은 30일 전)부터 앱 공지사항으로 알립니다. 변경 후에도 계속
          이용하면 바뀐 약관에 동의한 것으로 봅니다.
        </p>
      </LegalSection>

      <LegalSection title="제11조 (준거법과 분쟁 해결)">
        <p>이 약관은 대한민국 법을 따르며, 분쟁이 생기면 민사소송법에 따른 관할 법원에서 해결합니다.</p>
        <p>
          문의:{" "}
          <a href={`mailto:${CONTACT_EMAIL}`} className="text-navy underline underline-offset-2">
            {CONTACT_EMAIL}
          </a>{" "}
          ·{" "}
          <Link href="/privacy" className="text-navy underline underline-offset-2">
            개인정보처리방침
          </Link>
        </p>
      </LegalSection>
    </LegalPage>
  );
}
