"use client";

import { useState, useTransition } from "react";
import { Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { actionAdminDeleteApiToken } from "@/app/admin/actions/user-admin-actions";

/** 키 지우기 — 지운 순간부터 그 키를 쓰는 비서는 기록에 접근하지 못한다 */
export function DeleteKeyButton({ id, label }: { id: string; label: string }) {
  const [confirm, setConfirm] = useState(false);
  const [isPending, startTransition] = useTransition();
  const router = useRouter();

  if (confirm) {
    return (
      <div className="flex items-center justify-end gap-1">
        <button
          onClick={() =>
            startTransition(async () => {
              await actionAdminDeleteApiToken(id);
              router.refresh();
            })
          }
          disabled={isPending}
          className="px-2 py-1 text-xs bg-rose-600 text-white rounded-lg font-semibold disabled:opacity-50"
        >
          {isPending ? "..." : "삭제"}
        </button>
        <button
          onClick={() => setConfirm(false)}
          disabled={isPending}
          className="px-2 py-1 text-xs border border-border rounded-lg"
        >
          취소
        </button>
      </div>
    );
  }

  return (
    <button
      onClick={() => setConfirm(true)}
      title={`'${label}' 키 삭제`}
      aria-label={`'${label}' 키 삭제`}
      className="p-1.5 rounded-lg text-muted-foreground hover:text-rose-600 hover:bg-rose-50 transition-colors"
    >
      <Trash2 className="w-4 h-4" />
    </button>
  );
}
