"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Home, PenSquare, ClipboardList, BarChart3, Settings } from "lucide-react";
import { cn } from "@/lib/utils";

const tabs = [
  { href: "/home", label: "홈", icon: Home },
  { href: "/input", label: "입력", icon: PenSquare },
  { href: "/log", label: "기록", icon: ClipboardList },
  { href: "/graph", label: "그래프", icon: BarChart3 },
  { href: "/settings", label: "설정", icon: Settings },
];

export function BottomNav() {
  const pathname = usePathname();
  // 누른 탭을 이동이 끝나기 전에 바로 활성으로 그린다 (네이티브 탭바와 같은 반응).
  // 프리페치가 만료돼 서버 왕복을 기다리는 이동에서도 "눌렸다"는 게 즉시 보여,
  // 반응이 없다고 여러 번 누르는 일을 막는다. 경로가 바뀌면 실제 상태로 돌아간다.
  const [pendingHref, setPendingHref] = useState<string | null>(null);
  useEffect(() => {
    setPendingHref(null);
  }, [pathname]);
  const activeHref = pendingHref ?? pathname;

  return (
    <nav className="fixed bottom-0 left-1/2 -translate-x-1/2 w-full max-w-[480px] bg-white border-t border-border z-50">
      <div className="flex items-center justify-around h-20">
        {tabs.map((tab) => {
          const isActive = activeHref === tab.href;
          const Icon = tab.icon;
          return (
            <Link
              key={tab.href}
              href={tab.href}
              prefetch={true}
              data-testid={`nav-${tab.href.slice(1)}`}
              onClick={() => {
                if (tab.href !== pathname) setPendingHref(tab.href);
              }}
              className={cn(
                "flex flex-col items-center justify-center gap-0.5 w-full h-full min-h-[44px] min-w-[44px] text-xs transition-colors",
                isActive
                  ? "text-navy font-semibold"
                  : "text-muted-foreground"
              )}
            >
              <Icon className={cn("w-5 h-5", isActive && "stroke-[2.5]")} />
              <span>{tab.label}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
