"use client";

import { useEffect, useState } from "react";
import { ChevronLeft, ChevronRight, ChevronsRight } from "lucide-react";
import { cn } from "@/lib/utils";
import { formatDate } from "@/lib/utils/date-utils";
import { fetchInputDates } from "@/lib/api/input-api";

interface DateHeaderProps {
  date: string;
  day: number;
  isClosed: boolean;
  /** 건너뛴 날 (closed 이지만 마감 아님) — "마감됨" 대신 "건너뜀" 표시 */
  isSkipped?: boolean;
  /** 오늘 이전의 밀린(미마감) 날 수 */
  pendingDays?: number;
  /** 밀린 날 배너의 "모두 건너뛰기" */
  onSkipPending?: () => void;
  /** 오늘이 아닐 때 보이는 "오늘로" 이동 */
  onToday?: () => void;
  canGoPrev: boolean;
  canGoNext: boolean;
  onPrev: () => void;
  onNext: () => void;
  minDate?: string;
  onDateSelect?: (date: string) => void;
}

function getDayOfWeek(dateStr: string) {
  const days = ["일", "월", "화", "수", "목", "금", "토"];
  return days[new Date(dateStr + "T00:00:00").getDay()];
}

function formatDateLabel(dateStr: string) {
  const d = new Date(dateStr + "T00:00:00");
  return `${d.getMonth() + 1}/${d.getDate()}`;
}

function CalendarPicker({
  currentDate,
  minDate,
  maxDate,
  onSelect,
  onClose,
}: {
  currentDate: string;
  minDate: string;
  maxDate: string;
  onSelect: (date: string) => void;
  onClose: () => void;
}) {
  const initDate = new Date(currentDate + "T00:00:00");
  const [viewYear, setViewYear] = useState(initDate.getFullYear());
  const [viewMonth, setViewMonth] = useState(initDate.getMonth());
  const [showYearPicker, setShowYearPicker] = useState(false);
  // 하나라도 입력한 날 — 달력을 열 때 한 번 받아 온다 (날짜 칼럼만, 응답이 오면 점이 나타난다)
  const [inputDates, setInputDates] = useState<Set<string>>(() => new Set());
  useEffect(() => {
    let alive = true;
    fetchInputDates(minDate)
      .then((dates) => {
        if (alive) setInputDates(new Set(dates));
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [minDate]);

  const prevMonth = () => {
    if (viewMonth === 0) {
      setViewYear((y) => y - 1);
      setViewMonth(11);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const nextMonth = () => {
    if (viewMonth === 11) {
      setViewYear((y) => y + 1);
      setViewMonth(0);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  // Build day cells (pad start with nulls for day-of-week offset, always 6 rows)
  const firstDow = new Date(viewYear, viewMonth, 1).getDay(); // 0=Sun
  const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
  const cells: (number | null)[] = [];
  for (let i = 0; i < firstDow; i++) cells.push(null);
  for (let d = 1; d <= daysInMonth; d++) cells.push(d);
  // 항상 6행(42칸)으로 패딩 — 월 이동 시 달력 높이 고정
  while (cells.length < 42) cells.push(null);

  // Year range from minDate year to maxDate year
  const minYear = new Date(minDate + "T00:00:00").getFullYear();
  const maxYear = new Date(maxDate + "T00:00:00").getFullYear();
  const years = Array.from({ length: maxYear - minYear + 1 }, (_, i) => minYear + i);

  const todayStr = maxDate;

  return (
    <div className="fixed inset-0 z-[60] flex items-end justify-center sm:items-center">
      <div className="absolute inset-0 bg-black/40" onClick={onClose} />
      <div className="relative bg-white rounded-t-2xl sm:rounded-2xl shadow-xl w-full max-w-[400px] mx-auto p-4 pb-6">
        {/* Month navigation header */}
        <div className="flex items-center justify-between mb-3">
          <button
            onClick={prevMonth}
            className="p-2 rounded-lg hover:bg-secondary min-w-[44px] min-h-[44px] flex items-center justify-center"
            aria-label="이전 달"
          >
            <ChevronLeft className="w-5 h-5" />
          </button>
          <button
            onClick={() => setShowYearPicker((v) => !v)}
            className="text-base font-bold px-3 py-1.5 rounded-lg hover:bg-secondary transition-colors"
          >
            {viewYear}년 {viewMonth + 1}월
          </button>
          <button
            onClick={nextMonth}
            className="p-2 rounded-lg hover:bg-secondary min-w-[44px] min-h-[44px] flex items-center justify-center"
            aria-label="다음 달"
          >
            <ChevronRight className="w-5 h-5" />
          </button>
        </div>

        {showYearPicker ? (
          <div className="grid grid-cols-3 gap-2 py-2">
            {years.map((y) => (
              <button
                key={y}
                onClick={() => {
                  setViewYear(y);
                  setShowYearPicker(false);
                }}
                className={cn(
                  "py-2.5 rounded-xl text-sm font-medium transition-colors",
                  y === viewYear
                    ? "bg-navy text-white"
                    : "bg-secondary text-foreground hover:bg-secondary/70"
                )}
              >
                {y}년
              </button>
            ))}
          </div>
        ) : (
          <>
            {/* Day-of-week headers */}
            <div className="grid grid-cols-7 mb-1">
              {["일", "월", "화", "수", "목", "금", "토"].map((dow) => (
                <div
                  key={dow}
                  className="text-center text-xs text-muted-foreground py-1.5 font-medium"
                >
                  {dow}
                </div>
              ))}
            </div>

            {/* Day cells */}
            <div className="grid grid-cols-7 gap-y-1">
              {cells.map((day, i) => {
                if (!day) return <div key={i} />;
                const dateStr = `${viewYear}-${String(viewMonth + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
                const isDisabled = dateStr > maxDate || dateStr < minDate;
                const isSelected = dateStr === currentDate;
                const isToday = dateStr === todayStr;
                const hasInput = inputDates.has(dateStr);
                return (
                  <button
                    key={i}
                    disabled={isDisabled}
                    onClick={() => {
                      onSelect(dateStr);
                      onClose();
                    }}
                    className={cn(
                      "relative aspect-square flex items-center justify-center text-sm rounded-full transition-colors mx-auto w-9 h-9",
                      isSelected
                        ? "bg-navy text-white font-bold"
                        : isDisabled
                        ? "text-muted-foreground/30 cursor-default"
                        : isToday
                        ? "text-navy font-bold hover:bg-secondary"
                        : "text-foreground hover:bg-secondary"
                    )}
                  >
                    {day}
                    {hasInput && (
                      <span
                        aria-label="입력한 날"
                        data-testid="calendar-input-dot"
                        className={cn(
                          "absolute bottom-[3px] left-1/2 -translate-x-1/2 w-1 h-1 rounded-full",
                          isSelected ? "bg-white/80" : "bg-navy/60"
                        )}
                      />
                    )}
                  </button>
                );
              })}
            </div>
          </>
        )}

        <button
          onClick={onClose}
          className="mt-4 w-full py-2.5 rounded-xl border border-border text-sm text-muted-foreground hover:bg-secondary transition-colors"
        >
          닫기
        </button>
      </div>
    </div>
  );
}

/** 밀린 날 배너를 띄우는 최소 일수 — 하루짜리는 하단 "건너뛰기"로 충분하다 */
export const PENDING_BANNER_MIN = 2;

export function DateHeader({
  date,
  day,
  isClosed,
  isSkipped = false,
  pendingDays,
  onSkipPending,
  onToday,
  canGoPrev,
  canGoNext,
  onPrev,
  onNext,
  minDate,
  onDateSelect,
}: DateHeaderProps) {
  const [calendarOpen, setCalendarOpen] = useState(false);
  const dayLabel = Number.isFinite(day) && day > 0 ? `D+${day}` : null;
  // KST 기준 오늘 — toISOString(UTC)은 오전 9시 전엔 어제가 돼 달력에서 오늘을 막았다.
  const todayStr = formatDate(new Date());
  const showToday = !!onToday && date !== todayStr;

  return (
    <div className="px-4 pt-4">
      <div className="flex items-center justify-between mb-2">
        <button
          onClick={canGoPrev ? onPrev : undefined}
          disabled={!canGoPrev}
          data-testid="date-prev"
          className={cn(
            "p-2 min-w-[44px] min-h-[44px] flex items-center justify-center rounded-lg transition-colors",
            canGoPrev
              ? "hover:bg-secondary text-foreground"
              : "text-muted-foreground/30 cursor-default"
          )}
        >
          <ChevronLeft className="w-5 h-5" />
        </button>

        <div data-testid="date-display" className="text-center">
          <button
            onClick={() => onDateSelect && setCalendarOpen(true)}
            className={cn(
              "flex items-center gap-2 text-lg font-bold rounded-lg px-2 py-1 transition-colors",
              onDateSelect
                ? "hover:bg-secondary cursor-pointer"
                : "cursor-default"
            )}
          >
            <span>
              {formatDateLabel(date)} {getDayOfWeek(date)}요일
            </span>
            {dayLabel && (
              <span className="text-muted-foreground text-sm font-normal">
                {dayLabel}
              </span>
            )}
          </button>
          {(isClosed || showToday) && (
            <div className="mt-1 flex items-center justify-center gap-1.5">
              {isClosed &&
                (isSkipped ? (
                  <span
                    data-testid="date-status-skipped"
                    className="text-xs px-2 py-px rounded-full border border-dashed border-muted-foreground/40 text-muted-foreground"
                  >
                    건너뜀
                  </span>
                ) : (
                  <span className="text-xs px-2 py-0.5 rounded-full bg-secondary text-muted-foreground">
                    마감됨
                  </span>
                ))}
              {showToday && (
                <button
                  type="button"
                  onClick={onToday}
                  data-testid="date-today"
                  aria-label="오늘로 이동"
                  className="relative inline-flex items-center gap-0.5 h-5 pl-2 pr-1 rounded-full text-xs font-semibold text-navy bg-navy/[0.07] hover:bg-navy/[0.12] active:bg-navy/[0.16] transition-colors before:absolute before:-inset-x-1 before:-inset-y-3 before:content-['']"
                >
                  오늘로
                  <ChevronsRight className="w-3.5 h-3.5" strokeWidth={2.25} />
                </button>
              )}
            </div>
          )}
        </div>

        <button
          onClick={canGoNext ? onNext : undefined}
          disabled={!canGoNext}
          data-testid="date-next"
          className={cn(
            "p-2 min-w-[44px] min-h-[44px] flex items-center justify-center rounded-lg transition-colors",
            canGoNext
              ? "hover:bg-secondary text-foreground"
              : "text-muted-foreground/30 cursor-default"
          )}
        >
          <ChevronRight className="w-5 h-5" />
        </button>
      </div>

      {pendingDays !== undefined && pendingDays >= PENDING_BANNER_MIN && (
        <div
          data-testid="pending-banner"
          className={cn(
            "flex items-center bg-coral-light border border-coral/30 rounded-lg text-xs text-coral font-medium",
            onSkipPending ? "justify-between gap-2 pl-3 pr-1 py-1" : "justify-center px-3 py-2"
          )}
        >
          <span>{pendingDays}일치 기록이 밀려 있어요</span>
          {onSkipPending && (
            <button
              type="button"
              onClick={onSkipPending}
              data-testid="skip-pending-open"
              className="shrink-0 px-2.5 py-1.5 rounded-md font-semibold hover:bg-coral/10 active:bg-coral/15 transition-colors"
            >
              모두 건너뛰기
            </button>
          )}
        </div>
      )}

      {calendarOpen && onDateSelect && (
        <CalendarPicker
          currentDate={date}
          minDate={minDate ?? "2020-01-01"}
          maxDate={todayStr}
          onSelect={onDateSelect}
          onClose={() => setCalendarOpen(false)}
        />
      )}
    </div>
  );
}
