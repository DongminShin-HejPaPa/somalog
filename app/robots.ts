import type { MetadataRoute } from "next";
import { siteOrigin } from "@/lib/site";

/** 검색 엔진에는 소개·약관·방침만 — 앱 화면은 로그인 뒤라 색인할 것이 없다 */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        allow: ["/$", "/privacy", "/terms"],
        disallow: ["/"],
      },
    ],
    host: siteOrigin(),
  };
}
