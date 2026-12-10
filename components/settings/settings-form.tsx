"use client";

import { useState, useEffect, useTransition, useRef } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { cn } from "@/lib/utils";
import { useSettings } from "@/lib/contexts/settings-context";
import type { Settings, CustomFieldDef } from "@/lib/types";
import Link from "next/link";
import { LogOut, UserPen, ChevronRight, ChevronDown, Trash2, Trophy, Target, Bot, SlidersHorizontal, Plug, Database, UserCog } from "lucide-react";
import { serverResetAllData, serverLoadDemoData } from "@/app/actions/data-actions";
import { actionDeleteCustomField } from "@/app/actions/settings-actions";
import { DIET_PRESETS, computePresetMonths } from "@/lib/utils/diet-presets";
import { logout, deleteAccount } from "@/app/actions/auth-actions";
import { AccountInfoDialog } from "./account-info-dialog";
import { actionGetRecentDailyLogs } from "@/app/actions/log-actions";
import { logStore } from "@/lib/stores/log-store";
import { wipeLocalUserData } from "@/lib/utils/local-data";
import { markBragMilestonesSeen } from "@/lib/utils/brag-schedule";
import { formatDate } from "@/lib/utils/date-utils";
import { computeRecommendedWater } from "@/lib/utils/compute-daily";
import {
  MAX_PRESETS_PER_FIELD,
  PRESET_FIELDS,
  PRESET_FIELD_LABELS,
  emptyInputPresets,
} from "@/lib/utils/input-presets";
import { NewChapterModal } from "@/components/chapter/new-chapter-modal";

type DialogState = "idle" | "confirm-reset" | "confirm-onboarding" | "confirm-demo" | "confirm-delete-custom-field" | "confirm-delete-account" | "confirm-delete-account-final";

const coachStyles = [
  { value: "strong", label: "팩트 위주 / 강한 코치", desc: "위로보다 수치와 사실로 강하게" },
  { value: "balanced", label: "균형잡힌 조언", desc: "팩트 기반 + 격려 병행" },
  { value: "empathy", label: "위로와 공감 중심", desc: "부드럽게, 정서 우선" },
  { value: "data", label: "데이터 리포터", desc: "감정 없이 수치와 트렌드만" },
];

const dietPresets = DIET_PRESETS;

function getDietPresetDesc(preset: typeof dietPresets[0], startWeight: number, targetWeight: number): string {
  if (preset.value === "custom") return "목표 기간 직접 입력";
  const months = computePresetMonths(preset.value, startWeight, targetWeight);
  const hasValidWeights = startWeight > 0 && targetWeight > 0 && targetWeight < startWeight;
  return hasValidWeights
    ? `${months}개월, ~${preset.ratePerMonth}kg/월, ${preset.coaching}`
    : `${months}개월, ${preset.coaching}`;
}

const PRESET_CRITERIA = ["역대최저", "0.5kg", "1.0kg"];

const intensiveCriteria = [
  { value: "역대최저", label: "역대 최저 체중 초과 시", desc: "가장 엄격 (추천)" },
  { value: "0.5kg", label: "최저 +0.5kg 초과 시", desc: "소폭 완화" },
  { value: "1.0kg", label: "최저 +1.0kg 초과 시", desc: "관대한 기준" },
  { value: "직접입력", label: "직접 기준 입력", desc: "" },
];

/** 설정을 성격별로 묶는 접이식 카테고리 그룹 (색상 헤더 + 펼치기) */
/** 설정 카테고리 머리 — 접기 그룹(CategoryGroup)과 이동 링크(CategoryLink)가 같은 모양을 쓴다 */
function CategoryHeading({
  title,
  subtitle,
  icon,
  titleClass,
  iconWrapClass,
}: {
  title: string;
  subtitle: string;
  icon: React.ReactNode;
  titleClass: string;
  iconWrapClass: string;
}) {
  return (
    <span className="flex items-center gap-2.5">
      <span className={cn("w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0", iconWrapClass)}>
        {icon}
      </span>
      <span className="text-left">
        <span className={cn("block text-sm font-bold", titleClass)}>{title}</span>
        <span className="block text-[11px] text-muted-foreground">{subtitle}</span>
      </span>
    </span>
  );
}

/** 별도 화면으로 들어가는 카테고리 (AI 비서 연결 등) — 접기 그룹과 같은 머리, 오른쪽 화살표 */
function CategoryLink({
  href,
  headerClass,
  ...heading
}: {
  href: string;
  title: string;
  subtitle: string;
  icon: React.ReactNode;
  headerClass: string;
  titleClass: string;
  iconWrapClass: string;
}) {
  return (
    <div className="border-b-[6px] border-secondary">
      <Link
        href={href}
        className={cn("w-full flex items-center justify-between px-4 py-3.5 transition-colors", headerClass)}
      >
        <CategoryHeading {...heading} />
        <ChevronRight className="w-5 h-5 text-muted-foreground flex-shrink-0" />
      </Link>
    </div>
  );
}

function CategoryGroup({
  title,
  subtitle,
  icon,
  open,
  onToggle,
  headerClass,
  titleClass,
  iconWrapClass,
  children,
}: {
  title: string;
  subtitle: string;
  icon: React.ReactNode;
  open: boolean;
  onToggle: () => void;
  headerClass: string;
  titleClass: string;
  iconWrapClass: string;
  children: React.ReactNode;
}) {
  return (
    <div className="border-b-[6px] border-secondary">
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        className={cn("w-full flex items-center justify-between px-4 py-3.5 transition-colors", headerClass)}
      >
        <CategoryHeading title={title} subtitle={subtitle} icon={icon} titleClass={titleClass} iconWrapClass={iconWrapClass} />
        <ChevronDown className={cn("w-5 h-5 text-muted-foreground transition-transform flex-shrink-0", open && "rotate-180")} />
      </button>
      {open && <div>{children}</div>}
    </div>
  );
}

function Section({ title, children, highlight }: { title: string; children: React.ReactNode; highlight?: boolean }) {
  return (
    <div className="relative px-4 py-4 border-b border-border">
      {highlight && (
        <div className="absolute inset-0 ring-[3px] ring-inset ring-amber-400 bg-amber-50 pointer-events-none" />
      )}
      <h3 className={cn("relative text-sm font-semibold mb-3", highlight && "text-amber-700")}>{title}</h3>
      <div className="relative">{children}</div>
    </div>
  );
}

function InputField({
  label,
  value,
  suffix,
  onChange,
  testId,
  inputMode,
  type,
}: {
  label: string;
  value: string;
  suffix?: string;
  onChange: (v: string) => void;
  testId?: string;
  inputMode?: React.HTMLAttributes<HTMLInputElement>["inputMode"];
  type?: string;
}) {
  const [localVal, setLocalVal] = useState(value);

  // 부모에서 value가 바뀌면 (예: 프리셋 선택) 동기화
  useEffect(() => {
    setLocalVal(value);
  }, [value]);

  return (
    <div className="flex items-center justify-between py-2">
      <label className="text-sm text-muted-foreground">{label}</label>
      <div className="flex items-center gap-1">
        <input
          type={type ?? "text"}
          inputMode={inputMode}
          value={localVal}
          onChange={(e) => setLocalVal(e.target.value)}
          onBlur={() => onChange(localVal)}
          onKeyDown={(e) => { if (e.key === "Enter") onChange(localVal); }}
          data-testid={testId}
          className="w-24 text-right px-2 py-1.5 text-sm border border-border rounded-lg focus:outline-none focus:ring-2 focus:ring-navy/20 min-h-[36px]"
        />
        {suffix && <span className="text-sm text-muted-foreground">{suffix}</span>}
      </div>
    </div>
  );
}

/** 루틴/코치스타일/프리셋 추가 항목 리스트 — 추가/수정/삭제 지원 */
function ExtraItemList({
  items,
  placeholder,
  onChange,
  max,
}: {
  items: string[];
  placeholder: string;
  onChange: (items: string[]) => void;
  /** 최대 개수 — 도달하면 추가 버튼 대신 안내 문구 노출 */
  max?: number;
}) {
  const [editingIndex, setEditingIndex] = useState<number | null>(null);
  const [editingValue, setEditingValue] = useState("");
  const [isAdding, setIsAdding] = useState(false);
  const [newValue, setNewValue] = useState("");

  const handleEditStart = (i: number) => {
    setEditingIndex(i);
    setEditingValue(items[i]);
  };

  const handleEditSave = (i: number) => {
    if (!editingValue.trim()) return;
    const updated = [...items];
    updated[i] = editingValue.trim();
    onChange(updated);
    setEditingIndex(null);
  };

  const handleEditCancel = () => {
    setEditingIndex(null);
    setEditingValue("");
  };

  const handleDelete = (i: number) => {
    onChange(items.filter((_, idx) => idx !== i));
    if (editingIndex === i) setEditingIndex(null);
  };

  const handleAddConfirm = () => {
    const trimmed = newValue.trim();
    if (!trimmed) return;
    if (max != null && items.length >= max) return;
    if (items.includes(trimmed)) {
      setIsAdding(false);
      setNewValue("");
      return;
    }
    onChange([...items, trimmed]);
    setIsAdding(false);
    setNewValue("");
  };

  const handleAddCancel = () => {
    setIsAdding(false);
    setNewValue("");
  };

  return (
    <div className="space-y-1.5 mt-2">
      {items.map((item, i) =>
        editingIndex === i ? (
          <div key={i} className="flex items-center gap-2">
            <input
              type="text"
              value={editingValue}
              onChange={(e) => setEditingValue(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") handleEditSave(i);
                if (e.key === "Escape") handleEditCancel();
              }}
              autoFocus
              className="flex-1 px-2 py-1.5 text-sm border border-navy rounded-lg focus:outline-none focus:ring-2 focus:ring-navy/20 min-h-[36px]"
            />
            <button
              onClick={() => handleEditSave(i)}
              className="px-2 py-1 text-sm text-navy font-medium min-h-[36px]"
            >
              저장
            </button>
            <button
              onClick={handleEditCancel}
              className="px-2 py-1 text-sm text-muted-foreground min-h-[36px]"
            >
              취소
            </button>
          </div>
        ) : (
          <div key={i} className="flex items-center gap-2 py-1.5 px-3 bg-secondary rounded-lg">
            <span className="flex-1 text-sm truncate">{item}</span>
            <button
              onClick={() => handleEditStart(i)}
              className="text-xs text-navy px-2 py-1 rounded hover:bg-navy/10 transition-colors"
            >
              수정
            </button>
            <button
              onClick={() => handleDelete(i)}
              className="text-xs text-coral px-2 py-1 rounded hover:bg-coral/10 transition-colors"
            >
              삭제
            </button>
          </div>
        )
      )}
      {isAdding ? (
        <div className="flex items-center gap-2">
          <input
            type="text"
            value={newValue}
            onChange={(e) => setNewValue(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") handleAddConfirm();
              if (e.key === "Escape") handleAddCancel();
            }}
            placeholder={placeholder}
            autoFocus
            className="flex-1 px-2 py-1.5 text-sm border border-navy rounded-lg focus:outline-none focus:ring-2 focus:ring-navy/20 min-h-[36px]"
          />
          <button
            onClick={handleAddConfirm}
            className="px-2 py-1 text-sm text-navy font-medium min-h-[36px]"
          >
            추가
          </button>
          <button
            onClick={handleAddCancel}
            className="px-2 py-1 text-sm text-muted-foreground min-h-[36px]"
          >
            취소
          </button>
        </div>
      ) : max != null && items.length >= max ? (
        <p className="text-xs text-muted-foreground mt-1">
          최대 {max}개까지 등록할 수 있어요
        </p>
      ) : (
        <button
          onClick={() => setIsAdding(true)}
          className="text-sm text-navy font-medium mt-1"
        >
          + 추가
        </button>
      )}
    </div>
  );
}

export function SettingsForm({ isAdmin = false }: { isAdmin?: boolean }) {
  const { settings, updateSettings, syncSettings, resetAllSettings, loadDemoSettings, isLoaded, userId } = useSettings();
  const [form, setForm] = useState<Settings>(settings);
  const [saved, setSaved] = useState(false);
  const [dialog, setDialog] = useState<DialogState>("idle");
  const [showLogoutConfirm, setShowLogoutConfirm] = useState(false);
  const [showAccountInfo, setShowAccountInfo] = useState(false);
  const [isPending, startTransition] = useTransition();
  // 직접입력 기준 임시 입력값
  const [customCriteria, setCustomCriteria] = useState("");

  // 맞춤 입력 설정 UI 상태
  const [isAddingCustomField, setIsAddingCustomField] = useState(false);
  const [isFromDirectLink, setIsFromDirectLink] = useState(false);
  const [blinkOn, setBlinkOn] = useState(false);
  const [customFieldDraft, setCustomFieldDraft] = useState<CustomFieldDef>({
    name: "",
    type: "text",
    options: ["", "", ""],
  });
  // 생년월일 하이라이트 상태
  const [isBirthDateFromDirectLink, setIsBirthDateFromDirectLink] = useState(false);
  const [birthDateBlinkOn, setBirthDateBlinkOn] = useState(false);
  const birthDateRef = useRef<HTMLDivElement>(null);

  const router = useRouter();
  const searchParams = useSearchParams();
  const customFieldNameRef = useRef<HTMLInputElement>(null);

  const [latestWeight, setLatestWeight] = useState<number | null>(null);
  const [showNewChapter, setShowNewChapter] = useState(false);

  // 카테고리 펼침 상태 — 기본은 모두 접힘(한눈에 6개 카테고리). 딥링크 진입 시 해당 카테고리 자동 오픈.
  const [openCats, setOpenCats] = useState<Record<string, boolean>>({
    diet: false,
    ai: false,
    input: false,
    data: false,
    account: false,
  });
  const toggleCat = (k: string) => setOpenCats((s) => ({ ...s, [k]: !s[k] }));

  useEffect(() => {
    actionGetRecentDailyLogs(30).then((logs) => {
      const mostRecent = logs.find((l) => l.weight !== null);
      if (mostRecent) {
        setLatestWeight(mostRecent.weight);
      }
    });

    // 홈 탭 "추가 가능" 칩에서 직접 진입 시 맞춤 입력 추가 UI 바로 열기
    if (searchParams.get("addCustomField") === "true") {
      setIsAddingCustomField(true);
      setIsFromDirectLink(true);
      setBlinkOn(true);
      setOpenCats((s) => ({ ...s, input: true })); // 맞춤 입력은 '입력 맞춤' 카테고리 안
    }
    // 그래프 탭 생년월일 입력 유도 링크에서 직접 진입
    if (searchParams.get("highlightBirthDate") === "true") {
      setIsBirthDateFromDirectLink(true);
      setBirthDateBlinkOn(true);
      setOpenCats((s) => ({ ...s, diet: true })); // 생년월일은 '내 다이어트' 카테고리 안
    }
    // 세레머니 "새 목표 설정하기" 등에서 새 챕터 모달 자동 오픈
    if (searchParams.get("newChapter") === "1") {
      setShowNewChapter(true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams]);

  useEffect(() => {
    if (isLoaded) {
      setForm(settings);
      // 저장된 값이 프리셋이 아닌 경우 커스텀 값으로 복원
      if (!PRESET_CRITERIA.includes(settings.intensiveDayCriteria) &&
          settings.intensiveDayCriteria !== "직접입력") {
        setCustomCriteria(settings.intensiveDayCriteria);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isLoaded]);

  // 맞춤 입력 추가 폼이 열리면 해당 영역으로 스크롤
  useEffect(() => {
    if (!isAddingCustomField) return;
    const id = setTimeout(() => {
      customFieldNameRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
    }, 50);
    return () => clearTimeout(id);
  }, [isAddingCustomField]);

  // 350ms 간격으로 깜빡이다 2.5초 후 자동 종료 (맞춤 입력)
  useEffect(() => {
    if (!blinkOn && !isFromDirectLink) return;
    if (!isFromDirectLink) return;

    let count = 0;
    const totalBlinks = 4;
    setBlinkOn(true);

    const interval = setInterval(() => {
      count++;
      setBlinkOn((v) => !v);
      if (count >= totalBlinks * 2) {
        clearInterval(interval);
        setBlinkOn(false);
        setIsFromDirectLink(false);
      }
    }, 700);

    return () => clearInterval(interval);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isFromDirectLink]);

  // 생년월일 입력칸으로 스크롤
  useEffect(() => {
    if (!isBirthDateFromDirectLink) return;
    const id = setTimeout(() => {
      birthDateRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
    }, 50);
    return () => clearTimeout(id);
  }, [isBirthDateFromDirectLink]);

  // 생년월일 하이라이트 깜빡임
  useEffect(() => {
    if (!isBirthDateFromDirectLink) return;

    let count = 0;
    const totalBlinks = 4;
    setBirthDateBlinkOn(true);

    const interval = setInterval(() => {
      count++;
      setBirthDateBlinkOn((v) => !v);
      if (count >= totalBlinks * 2) {
        clearInterval(interval);
        setBirthDateBlinkOn(false);
        setIsBirthDateFromDirectLink(false);
      }
    }, 700);

    return () => clearInterval(interval);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isBirthDateFromDirectLink]);

  const handleChange = <K extends keyof Settings>(key: K, value: Settings[K]) => {
    setForm((prev) => {
      const next = { ...prev, [key]: value };
      // startWeight / targetWeight 변경 시 비커스텀 프리셋의 목표 기간 자동 재계산
      if ((key === "startWeight" || key === "targetWeight") && prev.dietPreset !== "custom") {
        const sw = key === "startWeight" ? (value as number) : prev.startWeight;
        const tw = key === "targetWeight" ? (value as number) : prev.targetWeight;
        next.targetMonths = computePresetMonths(prev.dietPreset, sw, tw);
      }
      return next;
    });
    setSaved(false);
  };

  const handlePresetChange = (value: Settings["dietPreset"]) => {
    setForm((prev) => ({
      ...prev,
      dietPreset: value,
      ...(value !== "custom"
        ? { targetMonths: computePresetMonths(value, prev.startWeight, prev.targetWeight) }
        : {}),
    }));
    setSaved(false);
  };

  // 의미적 검증
  const formErrors: string[] = [];
  if (form.startWeight > 0 && form.targetWeight > 0 && form.targetWeight >= form.startWeight) {
    formErrors.push("목표 체중이 시작 체중 이상입니다");
  }
  if (form.targetMonths <= 0) {
    formErrors.push("목표 기간은 1개월 이상이어야 합니다");
  }

  const handleSave = () => {
    if (formErrors.length > 0) return;
    updateSettings({ ...form });
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  };

  const handleDeleteCustomFieldConfirm = () => {
    startTransition(async () => {
      const updated = await actionDeleteCustomField();
      setForm((prev) => ({ ...prev, customField: updated.customField }));
      setDialog("idle");
    });
  };

  const handleSaveCustomField = () => {
    const name = customFieldDraft.name.trim();
    if (!name) return;
    const def: CustomFieldDef = { name, type: customFieldDraft.type };
    if (customFieldDraft.type === "select") {
      const opts = (customFieldDraft.options ?? []).map((o) => o.trim()).filter(Boolean);
      if (opts.length === 0) return;
      def.options = opts.slice(0, 3);
    }
    setForm((prev) => ({ ...prev, customField: def }));
    setIsAddingCustomField(false);
    setSaved(false);
  };

  /** 데이터 초기화 확인 → 서버 + 클라이언트 모두 리셋 → 온보딩 재시작 여부 묻기 */
  const handleResetConfirm = () => {
    startTransition(async () => {
      await serverResetAllData();
      resetAllSettings();
      setDialog("confirm-onboarding");
    });
  };

  /** 데모 데이터 불러오기 확인 → 서버 + 클라이언트 모두 데모 데이터로 교체 */
  const handleDemoConfirm = () => {
    startTransition(async () => {
      const demo = await serverLoadDemoData();
      // 데모의 지난 달(3개월 차 등)은 내 성과가 아니다 — 자랑 팝업을 띄우지 않는다
      markBragMilestonesSeen(userId, demo.dietStartDate, formatDate(new Date()));
      loadDemoSettings(demo);
      setForm({ ...demo });
      setDialog("idle");
      router.refresh();
    });
  };

  // 직접입력 선택 여부: 저장된 값이 프리셋 중 하나가 아니면 직접입력 상태
  const isCustomCriteriaSelected =
    !PRESET_CRITERIA.includes(form.intensiveDayCriteria) &&
    form.intensiveDayCriteria !== "직접입력";
  const criteriaButtonValue = isCustomCriteriaSelected ? "직접입력" : form.intensiveDayCriteria;

  // 수분 권장량 계산
  const currentBasisWeight = latestWeight ?? form.startWeight;
  const recommendedWater =
    currentBasisWeight > 0
      ? computeRecommendedWater(currentBasisWeight, form.gender)
      : null;

  return (
    <div>
      {/* 관리자 페이지 메뉴 (관리자 전용) */}
      {isAdmin && (
        <Link
          href="/admin"
          className="flex items-center justify-center gap-2 px-4 py-4 border-b border-border bg-navy/5 text-navy hover:bg-navy/10 active:bg-navy/15 transition-colors font-bold"
        >
          <span className="text-base leading-none">⚙️</span>
          관리자 페이지
        </Link>
      )}

      {/* 명예의 전당 메뉴 */}
      <Link
        href="/settings/chapters"
        className="flex items-center justify-between px-4 py-4 border-b border-border hover:bg-secondary/50 active:bg-secondary transition-colors"
      >
        <span className="inline-flex items-center gap-1.5 text-sm font-semibold">
          <Trophy className="w-4 h-4 text-amber-500" />
          명예의 전당
        </span>
        <ChevronRight className="w-4 h-4 text-muted-foreground" />
      </Link>

      {/* 공지사항 메뉴 */}
      <Link
        href="/settings/notices"
        className="flex items-center justify-between px-4 py-4 border-b border-border hover:bg-secondary/50 active:bg-secondary transition-colors"
      >
        <span className="text-sm font-semibold">공지사항</span>
        <ChevronRight className="w-4 h-4 text-muted-foreground" />
      </Link>

      <CategoryGroup
        title="내 다이어트"
        subtitle="신체 정보 · 목표 · 모드 · 수분"
        icon={<Target className="w-4 h-4 text-navy" />}
        open={openCats.diet}
        onToggle={() => toggleCat("diet")}
        headerClass="bg-navy/5 active:bg-navy/10"
        titleClass="text-navy"
        iconWrapClass="bg-navy/10"
      >

      <Section title="신체 정보">
        <InputField
          label="키"
          value={form.height.toString()}
          suffix="cm"
          inputMode="decimal"
          onChange={(v) => handleChange("height", Number(v) || 0)}
        />
        <div className="flex items-center justify-between py-2">
          <label className="text-sm text-muted-foreground">성별</label>
          <div className="flex gap-1.5">
            {(["남성", "여성"] as const).map((g) => (
              <button
                key={g}
                onClick={() => handleChange("gender", g)}
                className={cn(
                  "px-4 py-1.5 rounded-lg text-sm font-medium min-h-[36px] transition-colors",
                  form.gender === g
                    ? "bg-navy text-white"
                    : "bg-secondary text-muted-foreground"
                )}
              >
                {g}
              </button>
            ))}
          </div>
        </div>
        <div
          ref={birthDateRef}
          className={cn(
            "py-2 space-y-1.5 relative rounded-lg transition-colors",
            birthDateBlinkOn && "bg-amber-50"
          )}
        >
          {birthDateBlinkOn && (
            <div className="absolute inset-0 ring-[3px] ring-inset ring-amber-400 rounded-lg pointer-events-none" />
          )}
          <div className="flex items-center justify-between relative">
            <div>
              <label className="text-sm text-muted-foreground">생년월일</label>
              <span className="ml-1.5 text-xs text-muted-foreground/60">(선택)</span>
            </div>
            <div className="flex items-center gap-2">
              <input
                type="date"
                value={form.birthDate ?? ""}
                onChange={(e) => handleChange("birthDate", e.target.value || null)}
                max={new Date().toISOString().split("T")[0]}
                className="text-sm px-2 py-1.5 border border-border rounded-lg focus:outline-none focus:ring-2 focus:ring-navy/20 min-h-[36px] text-right"
              />
            </div>
          </div>
          <p className="text-xs text-muted-foreground/70 relative">
            입력 시 BMI·대사량·체성분 추정 등 더 정확한 건강 정보를 확인할 수 있어요.
          </p>
        </div>
      </Section>

      <Section title="다이어트 목표">
        <div className="space-y-2 mb-3">
          {dietPresets.map((p) => (
            <div key={p.value}>
              <button
                onClick={() => handlePresetChange(p.value as Settings["dietPreset"])}
                className={cn(
                  "w-full flex items-center justify-between px-3 py-3 rounded-xl border text-left min-h-[52px] transition-colors",
                  form.dietPreset === p.value
                    ? "border-navy bg-navy/5"
                    : "border-border"
                )}
              >
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-medium">{p.label}</span>
                    {p.badge && (
                      <span className="text-[10px] px-1.5 py-0.5 rounded bg-navy text-white">
                        {p.badge}
                      </span>
                    )}
                  </div>
                  <span className="text-xs text-muted-foreground">{getDietPresetDesc(p, form.startWeight, form.targetWeight)}</span>
                </div>
                <div
                  className={cn(
                    "w-5 h-5 rounded-full border-2 flex items-center justify-center",
                    form.dietPreset === p.value ? "border-navy" : "border-border"
                  )}
                >
                  {form.dietPreset === p.value && (
                    <div className="w-2.5 h-2.5 rounded-full bg-navy" />
                  )}
                </div>
              </button>
              {/* 내가 정할게 선택 시 목표기간 인라인 표시 */}
              {p.value === "custom" && form.dietPreset === "custom" && (
                <div className="mt-2 ml-2 pl-3 border-l-2 border-navy/30">
                  <InputField
                    label="목표 기간"
                    value={form.targetMonths.toString()}
                    suffix="개월"
                    inputMode="numeric"
                    onChange={(v) => handleChange("targetMonths", Number(v) || 0)}
                  />
                </div>
              )}
            </div>
          ))}
        </div>
        {/* 시작일·시작 체중은 직접 편집 대신 "새 챕터 시작"으로만 변경 */}
        <div className="flex items-center justify-between py-2">
          <div>
            <p className="text-sm text-muted-foreground">시작일 · 시작 체중</p>
            <p className="text-xs text-muted-foreground/70 mt-0.5">
              {form.dietStartDate || "—"} · {form.startWeight}kg
            </p>
          </div>
          <button
            onClick={() => setShowNewChapter(true)}
            className="px-3 py-1.5 rounded-lg text-sm font-medium min-h-[36px] bg-navy text-white hover:bg-navy/90 transition-colors"
          >
            🔄 새 챕터
          </button>
        </div>
        <p className="text-xs text-muted-foreground mb-1">
          새 목표를 세우거나 처음부터 다시 시작할 때 눌러요. 이전 챕터는 보존되고 며칠째가 1일부터 다시 시작돼요.
        </p>
        <InputField
          label="목표 체중"
          value={form.targetWeight.toString()}
          suffix="kg"
          inputMode="decimal"
          onChange={(v) => handleChange("targetWeight", Number(v) || 0)}
          testId="settings-target-weight"
        />
        {form.startWeight > 0 && form.targetWeight > 0 && form.targetWeight >= form.startWeight && (
          <p className="text-xs text-red-500 pb-1">목표 체중이 시작 체중 이상입니다</p>
        )}
        {/* 커스텀이 아닌 경우에만 목표 기간 별도 표시 */}
        {form.dietPreset !== "custom" && (
          <InputField
            label="목표 기간"
            value={form.targetMonths.toString()}
            suffix="개월"
            inputMode="numeric"
            onChange={(v) => {
              const n = Number(v);
              if (n > 0) handleChange("targetMonths", n);
            }}
          />
        )}
        {form.dietPreset !== "custom" && form.targetMonths <= 0 && (
          <p className="text-xs text-red-500 pb-1">목표 기간은 1개월 이상이어야 합니다</p>
        )}
        <div className="flex items-center justify-between py-2">
          <span className="text-sm text-muted-foreground">총 감량 목표</span>
          <span className="text-sm font-medium">
            {(form.startWeight - form.targetWeight).toFixed(1)} kg
          </span>
        </div>
        <div className="flex items-center justify-between py-2">
          <span className="text-sm text-muted-foreground">월 평균 목표</span>
          <span className="text-sm font-medium">
            {form.targetMonths > 0
              ? ((form.startWeight - form.targetWeight) / form.targetMonths).toFixed(1)
              : "0.0"}{" "}
            kg/월
          </span>
        </div>
      </Section>

      <Section title="다이어트 모드">
        <div className="flex items-center justify-between py-2">
          <div>
            <p className="text-sm text-muted-foreground">현재 모드</p>
            <p className="text-xs text-muted-foreground/70 mt-0.5">
              {form.mode === "losing"
                ? "목표 체중을 향해 감량 중이에요"
                : "목표를 이루고 지금 체중을 지키고 있어요"}
            </p>
          </div>
          <div className="flex gap-1.5">
            {(["losing", "maintaining"] as const).map((m) => (
              <button
                key={m}
                onClick={() => handleChange("mode", m)}
                className={cn(
                  "px-3 py-1.5 rounded-lg text-sm font-medium min-h-[36px] transition-colors",
                  form.mode === m
                    ? "bg-navy text-white"
                    : "bg-secondary text-muted-foreground"
                )}
              >
                {m === "losing" ? "감량 중" : "유지 중"}
              </button>
            ))}
          </div>
        </div>
        <p className="text-xs text-muted-foreground mt-1">
          목표를 달성하면 유지 중으로 바꿀 수 있어요. 유지 중에는 목표 체중에 다시
          도달해도 축하 세레머니가 뜨지 않아요. 다시 감량하려면 감량 중으로 바꾸거나
          새 챕터를 시작하세요.
        </p>
      </Section>

      <Section title="하루 수분 목표">
        <InputField
          label="수분 목표"
          value={form.waterGoal.toFixed(1)}
          suffix="L"
          inputMode="decimal"
          onChange={(v) => handleChange("waterGoal", Number(v) || 0)}
        />
        <p className="text-xs text-muted-foreground mt-1">
          {recommendedWater !== null ? (
            <>
              현재 신체 정보 기반 권장: {recommendedWater}L
              <button
                onClick={() => handleChange("waterGoal", recommendedWater)}
                className="ml-2 text-navy font-medium underline"
              >
                권장값으로 변경
              </button>
            </>
          ) : (
            "현재 체중을 입력하면 권장값을 계산해드려요"
          )}
        </p>
      </Section>

      </CategoryGroup>

      <CategoryGroup
        title="AI 코치"
        subtitle="코치 스타일 · 루틴 · Hard Reset Mode"
        icon={<Bot className="w-4 h-4 text-violet-600" />}
        open={openCats.ai}
        onToggle={() => toggleCat("ai")}
        headerClass="bg-violet-50 active:bg-violet-100"
        titleClass="text-violet-700"
        iconWrapClass="bg-violet-100"
      >

      <Section title="나의 루틴">
        <InputField
          label="몸무게 측정"
          value={form.routineWeightTime}
          onChange={(v) => handleChange("routineWeightTime", v)}
        />
<p className="text-xs text-muted-foreground mt-3 mb-1 font-medium">추가 루틴</p>
        <ExtraItemList
          items={form.routineExtra}
          placeholder="루틴 설명 (예: 점심 후 10분 산책)"
          onChange={(items) => handleChange("routineExtra", items)}
        />
        <p className="text-xs text-muted-foreground mt-3 p-2 bg-secondary rounded-lg">
          루틴 설정은 AI 코치 맥락 필터링에 사용됩니다. 잘못 설정하면 맥락에 맞지 않는 조언을 받을 수 있어요.
        </p>
      </Section>

      <Section title="Hard Reset Mode">
        <div className="flex items-center justify-between py-2 mb-3">
          <span className="text-sm">사용 여부</span>
          <button
            onClick={() => handleChange("intensiveDayOn", !form.intensiveDayOn)}
            className={cn(
              "relative w-12 h-7 rounded-full transition-colors",
              form.intensiveDayOn ? "bg-navy" : "bg-border"
            )}
          >
            <span
              className={cn(
                "absolute top-0.5 w-6 h-6 rounded-full bg-white shadow transition-transform",
                form.intensiveDayOn ? "left-[22px]" : "left-0.5"
              )}
            />
          </button>
        </div>
        <div className="space-y-2">
          {intensiveCriteria.map((c) => (
            <button
              key={c.value}
              onClick={() => {
                if (c.value === "직접입력") {
                  // 직접입력 선택 시: 기존 커스텀 값 유지, 아직 폼에 반영하지 않음
                  handleChange("intensiveDayCriteria", customCriteria || "직접입력");
                } else {
                  handleChange("intensiveDayCriteria", c.value);
                }
              }}
              className={cn(
                "w-full flex items-center justify-between px-3 py-2.5 rounded-xl border text-left min-h-[44px] transition-colors",
                criteriaButtonValue === c.value
                  ? "border-navy bg-navy/5"
                  : "border-border"
              )}
            >
              <div>
                <span className="text-sm">{c.label}</span>
                {c.value === "직접입력" && isCustomCriteriaSelected && (
                  <span className="text-xs text-navy ml-2 font-medium">
                    (현재: +{form.intensiveDayCriteria}kg)
                  </span>
                )}
                {c.desc && (
                  <span className="text-xs text-muted-foreground ml-2">{c.desc}</span>
                )}
              </div>
              <div
                className={cn(
                  "w-4 h-4 rounded-full border-2 flex items-center justify-center",
                  criteriaButtonValue === c.value ? "border-navy" : "border-border"
                )}
              >
                {criteriaButtonValue === c.value && (
                  <div className="w-2 h-2 rounded-full bg-navy" />
                )}
              </div>
            </button>
          ))}
        </div>
        {/* 직접입력 선택 시 커스텀 값 입력 */}
        {criteriaButtonValue === "직접입력" && (
          <div className="mt-3 p-3 bg-secondary rounded-xl">
            <p className="text-xs text-muted-foreground mb-2">
              최저 체중 대비 초과 기준 (kg)
            </p>
            <div className="flex items-center gap-2">
              <input
                type="number"
                inputMode="decimal"
                step="0.1"
                min="0"
                value={customCriteria}
                onChange={(e) => setCustomCriteria(e.target.value)}
                placeholder="예: 1.5"
                className="flex-1 px-3 py-2 text-sm border border-border rounded-lg focus:outline-none focus:ring-2 focus:ring-navy/20 min-h-[40px]"
              />
              <span className="text-sm text-muted-foreground">kg</span>
              <button
                onClick={() => {
                  const val = parseFloat(customCriteria);
                  if (!isNaN(val) && val >= 0) {
                    handleChange("intensiveDayCriteria", customCriteria);
                  }
                }}
                className="px-3 py-2 text-sm bg-navy text-white rounded-lg font-medium min-h-[40px]"
              >
                적용
              </button>
            </div>
            <p className="text-xs text-muted-foreground mt-1">
              예: 1.5 입력 시 최저 체중 +1.5kg 초과할 때 Hard Reset
            </p>
          </div>
        )}
      </Section>

      <Section title="코치 스타일">
        <div className="space-y-2 mb-3">
          {coachStyles.map((s) => (
            <button
              key={s.value}
              onClick={() =>
                handleChange("coachStylePreset", s.value as Settings["coachStylePreset"])
              }
              className={cn(
                "w-full flex items-center justify-between px-3 py-3 rounded-xl border text-left min-h-[52px] transition-colors",
                form.coachStylePreset === s.value
                  ? "border-navy bg-navy/5"
                  : "border-border"
              )}
            >
              <div>
                <span className="text-sm font-medium">{s.label}</span>
                <p className="text-xs text-muted-foreground">{s.desc}</p>
              </div>
              <div
                className={cn(
                  "w-5 h-5 rounded-full border-2 flex items-center justify-center",
                  form.coachStylePreset === s.value ? "border-navy" : "border-border"
                )}
              >
                {form.coachStylePreset === s.value && (
                  <div className="w-2.5 h-2.5 rounded-full bg-navy" />
                )}
              </div>
            </button>
          ))}
        </div>
        <p className="text-xs text-muted-foreground mb-1 font-medium">추가 지시사항</p>
        <ExtraItemList
          items={form.coachStyleExtra}
          placeholder="예: 아침에는 부드럽게 말해줘"
          onChange={(items) => handleChange("coachStyleExtra", items)}
        />
        <p className="text-xs text-muted-foreground mt-2">
          10개 초과 시 조언 품질이 저하될 수 있어요
        </p>
      </Section>

      </CategoryGroup>

      <CategoryGroup
        title="입력 맞춤"
        subtitle="자주 쓰는 메뉴 · 매일 추적할 나만의 항목"
        icon={<SlidersHorizontal className="w-4 h-4 text-emerald-600" />}
        open={openCats.input}
        onToggle={() => toggleCat("input")}
        headerClass="bg-emerald-50 active:bg-emerald-100"
        titleClass="text-emerald-700"
        iconWrapClass="bg-emerald-100"
      >

      {/* 자주 쓰는 메뉴 */}
      <Section title="자주 쓰는 메뉴">
        <p className="text-xs text-muted-foreground mb-3">
          운동·아침·점심·저녁·야식에서 자주 입력하는 내용을 항목별로 최대 {MAX_PRESETS_PER_FIELD}개까지
          등록해두면, 입력창 아래 칩을 탭해 한 번에 채울 수 있어요. 입력 화면에서 저장할 때
          체크해도 등록됩니다.
        </p>
        <div className="space-y-4">
          {PRESET_FIELDS.map((f) => (
            <div key={f}>
              <p className="text-xs font-medium text-muted-foreground">
                {PRESET_FIELD_LABELS[f]}
                <span className="ml-1 text-muted-foreground/60">
                  ({(form.inputPresets?.[f] ?? []).length}/{MAX_PRESETS_PER_FIELD})
                </span>
              </p>
              <ExtraItemList
                items={form.inputPresets?.[f] ?? []}
                placeholder={
                  f === "exercise" ? "예: 헬스 1시간" : "예: 닭가슴살 샐러드"
                }
                max={MAX_PRESETS_PER_FIELD}
                onChange={(items) =>
                  handleChange("inputPresets", {
                    ...(form.inputPresets ?? emptyInputPresets()),
                    [f]: items,
                  })
                }
              />
            </div>
          ))}
        </div>
      </Section>

      {/* 맞춤 입력 */}
      <Section title="맞춤 입력" highlight={blinkOn}>
        {form.customField ? (
          /* 이미 설정된 경우: 현재 설정 표시 + 삭제 버튼 */
          <div>
            <div className="p-3 bg-secondary rounded-xl mb-3">
              <div className="flex items-center justify-between mb-1">
                <span className="text-sm font-medium">{form.customField.name}</span>
                <span className="text-xs text-muted-foreground px-2 py-0.5 bg-background rounded-full border border-border">
                  {form.customField.type === "select" ? "선택형" : "직접 입력"}
                </span>
              </div>
              {form.customField.type === "select" && form.customField.options && (
                <div className="flex flex-wrap gap-1.5 mt-2">
                  {form.customField.options.map((opt, i) => (
                    <span key={i} className="text-xs px-2 py-1 bg-background border border-border rounded-lg">
                      {opt}
                    </span>
                  ))}
                </div>
              )}
            </div>

            {dialog === "confirm-delete-custom-field" ? (
              <div className="p-4 bg-amber-50 border border-amber-200 rounded-xl">
                <p className="text-sm font-semibold text-amber-800 mb-1">
                  맞춤 입력 항목을 삭제할까요?
                </p>
                <p className="text-xs text-amber-700 mb-1">
                  기존에 입력했던 맞춤 입력 내용은 모두 삭제됩니다.
                </p>
                <p className="text-xs text-amber-700 mb-4">
                  나머지 모든 입력은 문제 없이 보존됩니다!
                </p>
                <div className="flex gap-2">
                  <button
                    onClick={handleDeleteCustomFieldConfirm}
                    disabled={isPending}
                    className="flex-1 py-2.5 rounded-lg bg-amber-600 text-white text-sm font-semibold min-h-[44px] disabled:opacity-50 transition-colors"
                  >
                    {isPending ? "삭제 중..." : "삭제할게요"}
                  </button>
                  <button
                    onClick={() => setDialog("idle")}
                    disabled={isPending}
                    className="flex-1 py-2.5 rounded-lg border border-border text-sm font-medium min-h-[44px]"
                  >
                    취소
                  </button>
                </div>
              </div>
            ) : (
              <button
                onClick={() => setDialog("confirm-delete-custom-field")}
                className="flex items-center gap-1.5 text-sm text-coral font-medium"
              >
                <Trash2 className="w-3.5 h-3.5" />
                맞춤 입력 삭제
              </button>
            )}
          </div>
        ) : isAddingCustomField ? (
          /* 추가 폼 */
          <div className="space-y-3">
            <div>
              <label className="text-xs text-muted-foreground mb-1 block">이름</label>
              {/* iOS: 직접 탭 이벤트에서만 키보드가 열림 — 항목 이름이 비어있을 때만 표시 */}
              {isFromDirectLink && customFieldDraft.name === "" && (
                <button
                  type="button"
                  onClick={() => customFieldNameRef.current?.focus()}
                  className="w-full mb-1.5 py-2 rounded-xl bg-amber-400 text-amber-900 text-xs font-semibold text-center"
                >
                  여기를 탭하여 입력 시작 →
                </button>
              )}
              <input
                ref={customFieldNameRef}
                autoFocus
                type="text"
                placeholder="예: 간식, 스트레스 지수, 수면"
                value={customFieldDraft.name}
                onChange={(e) => setCustomFieldDraft((d) => ({ ...d, name: e.target.value }))}
                className="w-full px-3 py-2 text-sm border border-border rounded-xl focus:outline-none focus:ring-2 focus:ring-navy/20 min-h-[44px]"
                maxLength={20}
              />
            </div>

            <div>
              <label className="text-xs text-muted-foreground mb-1.5 block">입력 종류</label>
              <div className="flex gap-2">
                {(["text", "select"] as const).map((t) => (
                  <button
                    key={t}
                    onClick={() => setCustomFieldDraft((d) => ({ ...d, type: t }))}
                    className={cn(
                      "flex-1 py-2.5 rounded-xl text-sm font-medium min-h-[44px] transition-colors border",
                      customFieldDraft.type === t
                        ? "bg-navy text-white border-navy"
                        : "bg-secondary text-foreground border-border"
                    )}
                  >
                    {t === "text" ? "직접 입력" : "선택형"}
                  </button>
                ))}
              </div>
            </div>

            {customFieldDraft.type === "select" && (
              <div>
                <label className="text-xs text-muted-foreground mb-1.5 block">
                  선택지 (최대 3개)
                </label>
                <div className="space-y-2">
                  {[0, 1, 2].map((i) => (
                    <input
                      key={i}
                      type="text"
                      placeholder={`선택지 ${i + 1}${i === 0 ? " (필수)" : " (선택)"}`}
                      value={customFieldDraft.options?.[i] ?? ""}
                      onChange={(e) => {
                        const opts = [...(customFieldDraft.options ?? ["", "", ""])];
                        opts[i] = e.target.value;
                        setCustomFieldDraft((d) => ({ ...d, options: opts }));
                      }}
                      className="w-full px-3 py-2 text-sm border border-border rounded-xl focus:outline-none focus:ring-2 focus:ring-navy/20 min-h-[44px]"
                      maxLength={20}
                    />
                  ))}
                </div>
                <p className="text-xs text-muted-foreground mt-1">
                  예: 안 먹음, 조금 먹음, 많이 먹음
                </p>
              </div>
            )}

            <div className="flex gap-2">
              <button
                onClick={handleSaveCustomField}
                className="flex-1 py-2.5 rounded-xl bg-navy text-white text-sm font-semibold min-h-[44px]"
              >
                추가
              </button>
              <button
                onClick={() => setIsAddingCustomField(false)}
                className="flex-1 py-2.5 rounded-xl border border-border text-sm font-medium min-h-[44px]"
              >
                취소
              </button>
            </div>
          </div>
        ) : (
          /* 미설정 상태 */
          <div>
            <p className="text-xs text-muted-foreground mb-3">
              체중·수분·운동·식단·야식 외에 매일 추적하고 싶은 항목을 1개 추가할 수 있어요.
            </p>
            <button
              onClick={() => {
                setCustomFieldDraft({ name: "", type: "text", options: ["", "", ""] });
                setIsAddingCustomField(true);
              }}
              className="text-sm text-navy font-medium"
            >
              + 맞춤 입력 추가
            </button>
          </div>
        )}
      </Section>

      </CategoryGroup>

      {/* 저장 버튼 — 위 3개 카테고리(내 다이어트·AI 코치·입력 맞춤)의 값을 저장 */}
      <div className="px-4 py-4 border-b-[6px] border-secondary">
        <button
          onClick={handleSave}
          data-testid="settings-save"
          className={cn(
            "w-full py-3 rounded-xl text-sm font-semibold min-h-[48px] transition-colors",
            saved
              ? "bg-success text-white"
              : "bg-navy text-white active:scale-[0.98]"
          )}
        >
          {saved ? "저장 완료" : "저장"}
        </button>
      </div>

      {/* 데이터 관리 */}
      <CategoryGroup
        title="데이터 관리"
        subtitle="시작 도우미 · 데모 데이터 · 초기화"
        icon={<Database className="w-4 h-4 text-amber-600" />}
        open={openCats.data}
        onToggle={() => toggleCat("data")}
        headerClass="bg-amber-50 active:bg-amber-100"
        titleClass="text-amber-700"
        iconWrapClass="bg-amber-100"
      >
      <div className="px-4 py-4 space-y-3">

        {dialog === "idle" && (
          <>
            <Link
              href="/onboarding"
              className="flex items-center justify-center w-full py-3 rounded-xl text-sm font-medium text-coral border border-coral/30 hover:bg-coral-light transition-colors min-h-[48px]"
            >
              시작 도우미 다시 불러오기
            </Link>
            <button
              onClick={() => setDialog("confirm-demo")}
              data-testid="settings-demo"
              className="w-full py-3 rounded-xl text-sm font-medium min-h-[48px] text-coral border border-coral/30 hover:bg-coral-light transition-colors"
            >
              데모 데이터 불러오기
            </button>
            <button
              onClick={() => setDialog("confirm-reset")}
              data-testid="settings-reset"
              className="w-full py-3 rounded-xl text-sm font-medium min-h-[48px] text-coral border border-coral/30 hover:bg-coral-light transition-colors"
            >
              데이터 초기화
            </button>
          </>
        )}

        {dialog === "confirm-reset" && (
          <div className="p-4 bg-red-50 border border-red-200 rounded-xl">
            <p className="text-sm font-semibold text-red-800 mb-1">
              모든 기록과 설정이 삭제됩니다
            </p>
            <p className="text-xs text-red-600 mb-4">
              일별 기록, 주간 기록, 설정이 모두 초기화됩니다. 이 작업은 되돌릴 수 없어요.
            </p>
            <div className="flex gap-2">
              <button
                onClick={handleResetConfirm}
                disabled={isPending}
                className="flex-1 py-2.5 rounded-lg bg-red-600 text-white text-sm font-semibold min-h-[44px] disabled:opacity-50 transition-colors"
              >
                {isPending ? "초기화 중..." : "확인, 초기화할게요"}
              </button>
              <button
                onClick={() => setDialog("idle")}
                disabled={isPending}
                className="flex-1 py-2.5 rounded-lg bg-secondary text-foreground text-sm font-medium min-h-[44px] disabled:opacity-50 transition-colors"
              >
                취소
              </button>
            </div>
          </div>
        )}

        {dialog === "confirm-onboarding" && (
          <div className="p-4 bg-secondary border border-border rounded-xl">
            <p className="text-sm font-semibold mb-1">초기화 완료 ✓</p>
            <p className="text-sm text-muted-foreground mb-4">
              온보딩을 다시 시작하시겠어요?
            </p>
            <div className="flex gap-2">
              <button
                onClick={() => router.push("/onboarding")}
                className="flex-1 py-2.5 rounded-lg bg-navy text-white text-sm font-semibold min-h-[44px] transition-colors"
              >
                예, 시작할게요
              </button>
              <button
                onClick={() => setDialog("idle")}
                className="flex-1 py-2.5 rounded-lg bg-secondary text-foreground text-sm font-medium min-h-[44px] border border-border transition-colors"
              >
                아니오
              </button>
            </div>
          </div>
        )}

        {dialog === "confirm-demo" && (
          <div className="p-4 bg-amber-50 border border-amber-300 rounded-xl">
            <p className="text-sm font-semibold text-amber-800 mb-1">⚠️ 기존 데이터가 모두 삭제됩니다</p>
            <p className="text-xs text-amber-700 mb-1">
              현재 설정과 모든 기록이 삭제되고, 오늘까지 이어지는 약 3개월치 데모 데이터로 교체됩니다.
            </p>
            <p className="text-xs font-semibold text-amber-800 mb-4">이 작업은 되돌릴 수 없어요.</p>
            <div className="flex gap-2">
              <button
                onClick={handleDemoConfirm}
                disabled={isPending}
                className="flex-1 py-2.5 rounded-lg bg-amber-600 text-white text-sm font-semibold min-h-[44px] disabled:opacity-50 transition-colors"
              >
                {isPending ? "불러오는 중..." : "확인, 교체할게요"}
              </button>
              <button
                onClick={() => setDialog("idle")}
                disabled={isPending}
                className="flex-1 py-2.5 rounded-lg bg-secondary text-foreground text-sm font-medium min-h-[44px] border border-border disabled:opacity-50 transition-colors"
              >
                취소
              </button>
            </div>
          </div>
        )}
      </div>

      </CategoryGroup>

      {/* AI 비서 연결 (API 키) — 키 목록은 들어갔을 때만 읽는다 */}
      <CategoryLink
        href="/settings/agent-api"
        title="AI 비서 연결"
        subtitle="ChatGPT·Claude 같은 내 AI 비서로 기록 · API 키"
        icon={<Plug className="w-4 h-4 text-sky-600" />}
        headerClass="bg-sky-50 active:bg-sky-100"
        titleClass="text-sky-700"
        iconWrapClass="bg-sky-100"
      />

      {/* 계정 */}
      <CategoryGroup
        title="계정"
        subtitle="개인정보 변경 · 로그아웃 · 계정 삭제"
        icon={<UserCog className="w-4 h-4 text-slate-600" />}
        open={openCats.account}
        onToggle={() => toggleCat("account")}
        headerClass="bg-slate-50 active:bg-slate-100"
        titleClass="text-slate-700"
        iconWrapClass="bg-slate-200/70"
      >
      <div className="px-4 py-4 space-y-3">

        <button
          type="button"
          onClick={() => setShowAccountInfo(true)}
          data-testid="settings-account-info"
          className="w-full py-3 rounded-xl text-sm font-medium min-h-[48px] text-foreground border border-border hover:bg-secondary transition-colors flex items-center justify-center gap-2"
        >
          <UserPen className="w-4 h-4" />
          개인정보 변경
        </button>

        {!showLogoutConfirm ? (
          <button
            onClick={() => setShowLogoutConfirm(true)}
            data-testid="settings-logout"
            className="w-full py-3 rounded-xl text-sm font-medium min-h-[48px] text-muted-foreground border border-border hover:bg-secondary transition-colors flex items-center justify-center gap-2"
          >
            <LogOut className="w-4 h-4" />
            로그아웃
          </button>
        ) : (
          <div className="p-4 bg-secondary border border-border rounded-xl">
            <p className="text-sm font-semibold mb-1">로그아웃 하시겠어요?</p>
            <p className="text-xs text-muted-foreground mb-4">
              기록은 계정에 그대로 남아 있어요. 이 기기에 저장해 둔 사본만 지워져요.
            </p>
            <div className="flex gap-2">
              <button
                onClick={() => {
                  // 이 기기에 남은 내 기록 사본(localStorage·화면 캐시)을 지운 뒤 로그아웃 —
                  // 같은 기기를 쓰는 다른 사람에게 이전 화면이 뜨지 않도록 (lib/utils/local-data.ts)
                  startTransition(async () => {
                    logStore.resetInMemory();
                    await wipeLocalUserData();
                    await logout();
                  });
                }}
                disabled={isPending}
                className="flex-1 py-2.5 rounded-lg bg-navy text-white text-sm font-semibold min-h-[44px] disabled:opacity-50 transition-colors"
              >
                {isPending ? "로그아웃 중..." : "로그아웃"}
              </button>
              <button
                onClick={() => setShowLogoutConfirm(false)}
                disabled={isPending}
                className="flex-1 py-2.5 rounded-lg bg-secondary text-foreground text-sm font-medium min-h-[44px] border border-border disabled:opacity-50 transition-colors"
              >
                취소
              </button>
            </div>
          </div>
        )}

        {/* 계정 삭제 */}
        {dialog !== "confirm-delete-account" && dialog !== "confirm-delete-account-final" ? (
          <button
            type="button"
            onClick={() => setDialog("confirm-delete-account")}
            className="w-full py-3 rounded-xl text-sm font-medium min-h-[48px] text-red-500 border border-red-200 hover:bg-red-50 transition-colors"
          >
            계정 삭제
          </button>
        ) : dialog === "confirm-delete-account" ? (
          <div className="p-4 bg-red-50 border border-red-200 rounded-xl">
            <p className="text-sm font-semibold text-red-700 mb-1">정말로 계정을 삭제할까요?</p>
            <p className="text-xs text-red-600 mb-4">
              계정과 모든 기록(체중, 식단, 운동 등)이 <strong>영구 삭제</strong>되며 복구할 수 없습니다.
            </p>
            <div className="flex gap-2">
              <button
                onClick={() => setDialog("confirm-delete-account-final")}
                className="flex-1 py-2.5 rounded-lg bg-red-600 text-white text-sm font-semibold min-h-[44px] transition-colors"
              >
                삭제 진행
              </button>
              <button
                onClick={() => setDialog("idle")}
                className="flex-1 py-2.5 rounded-lg bg-secondary text-foreground text-sm font-medium min-h-[44px] border border-border transition-colors"
              >
                취소
              </button>
            </div>
          </div>
        ) : (
          <div className="p-4 bg-red-50 border border-red-200 rounded-xl">
            <p className="text-sm font-semibold text-red-700 mb-1">⚠️ 마지막 확인</p>
            <p className="text-xs text-red-600 mb-4">
              이 작업은 되돌릴 수 없습니다. 계정 삭제를 최종 확인합니다.
            </p>
            <div className="flex gap-2">
              <button
                onClick={() => startTransition(async () => {
                  // 계정 삭제 전 이 기기의 사본(localStorage·화면 캐시) 모두 정리 (server는 접근 불가)
                  logStore.resetInMemory();
                  await wipeLocalUserData();
                  const result = await deleteAccount();
                  if (result?.error) alert(result.error);
                })}
                disabled={isPending}
                className="flex-1 py-2.5 rounded-lg bg-red-700 text-white text-sm font-semibold min-h-[44px] disabled:opacity-50 transition-colors"
              >
                {isPending ? "삭제 중..." : "완전 삭제"}
              </button>
              <button
                onClick={() => setDialog("idle")}
                disabled={isPending}
                className="flex-1 py-2.5 rounded-lg bg-secondary text-foreground text-sm font-medium min-h-[44px] border border-border disabled:opacity-50 transition-colors"
              >
                취소
              </button>
            </div>
          </div>
        )}

      </div>
      </CategoryGroup>

      {/* 하단 링크 — 카테고리를 접어도 늘 보이게 */}
      <div className="flex justify-center gap-4 pt-5 pb-24">
        <Link href="/terms" className="text-xs text-muted-foreground underline underline-offset-2">
          이용약관
        </Link>
        <span className="text-xs text-muted-foreground">·</span>
        <Link href="/privacy" className="text-xs text-muted-foreground underline underline-offset-2">
          개인정보처리방침
        </Link>
      </div>

      {/* 개인정보 변경 다이얼로그 */}
      <AccountInfoDialog
        isOpen={showAccountInfo}
        onClose={() => setShowAccountInfo(false)}
      />

      {/* 새 챕터 시작 모달 */}
      {showNewChapter && (
        <NewChapterModal
          dietStartDate={form.dietStartDate}
          defaultStartWeight={latestWeight ?? form.currentWeight}
          currentChapterTarget={form.targetWeight}
          onClose={() => setShowNewChapter(false)}
          onSuccess={(updated) => {
            syncSettings(updated);
            setForm(updated);
            setShowNewChapter(false);
            router.refresh();
          }}
        />
      )}
    </div>
  );
}
