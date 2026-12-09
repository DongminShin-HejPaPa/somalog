/**
 * 에이전트 API 키 — 만들기·해시·읽기 (순수 함수, DB 없음).
 *
 * 생김새: `slk_` + 32바이트 난수(base64url 43자). 접두어가 있으면 로그·채팅에 실수로
 * 붙여 넣었을 때 사람도 시크릿 스캐너도 "키" 라는 걸 바로 알아본다.
 *
 * DB 에는 sha256 해시만 둔다. 256비트 난수라 무차별 대입이 불가능하므로 느린 해시가
 * 필요 없고, 해시가 곧 조회 키라 요청마다 인덱스 한 번으로 찾는다.
 */

import { createHash, randomBytes } from "node:crypto";

export const TOKEN_PREFIX = "slk_";
const TOKEN_PATTERN = /^slk_[A-Za-z0-9_-]{43}$/;

export function generateApiToken(): string {
  return TOKEN_PREFIX + randomBytes(32).toString("base64url");
}

export function hashApiToken(token: string): string {
  return createHash("sha256").update(token, "utf8").digest("hex");
}

/** 목록에서 어느 키인지 알아보게 하는 끝 4글자 */
export function tokenHint(token: string): string {
  return token.slice(-4);
}

/** 생김새부터 틀린 값은 DB 까지 가지 않고 돌려보낸다 */
export function isWellFormedToken(token: string): boolean {
  return TOKEN_PATTERN.test(token);
}

/** `Authorization: Bearer <키>` 에서 키만. 없거나 형식이 다르면 null */
export function bearerTokenOf(authorization: string | null | undefined): string | null {
  if (!authorization) return null;
  const m = /^Bearer\s+(\S+)\s*$/i.exec(authorization);
  return m ? m[1] : null;
}
