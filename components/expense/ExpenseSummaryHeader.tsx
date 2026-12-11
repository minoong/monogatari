"use client";

import { motion, useReducedMotion } from "framer-motion";
import { useLayoutEffect, useMemo, useRef, type RefObject } from "react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { WalletIcon } from "@/components/ui/wallet";
import { AnimatedKrw, AnimatedLocal } from "@/components/expense/animated-expense-amount";
import { useScrollProgress } from "@/hooks/use-scroll-progress";
import {
  EXPENSE_PERSON_META,
  summarizeExpenses,
  type Expense,
  type ExpensePerson,
} from "@/lib/expenses";
import "./expense-summary-header.css";

/** 펼친 영수증(168px)에서 접힌 띠(44px)만 남기는 스크롤 거리. expense-summary-header.css 의 PIN 과 같아야 한다. */
const SUMMARY_PIN_DISTANCE = 124;
/** 금액이 띠에 자리 잡는 데 걸리는 스크롤 거리(px). */
const SETTLE_DISTANCE = 76;
/** 정산 스텁이 찢기기 시작하는 스크롤 위치와, 다 떨어져 나가는 데 걸리는 거리(px). */
const TEAR_START = 14;
const TEAR_DISTANCE = 70;
/** 펼친 상태에서 아이콘·총액 행이 띠 행보다 아래로 내려가 있는 거리(px)와, 총액이 아이콘 오른쪽으로 비켜 있는 거리(px). */
const ICON_AMOUNT_RISE = 46;
const AMOUNT_OFFSET_X = 36;

const clamp01 = (value: number) => Math.min(1, Math.max(0, value));
const smoothstep = (value: number) => value * value * (3 - 2 * value);
const num = (value: number) => String(Math.round(value * 1000) / 1000);

type SummaryParts = Map<string, HTMLElement[]>;

/**
 * 스크롤 위치(0~SUMMARY_PIN_DISTANCE)에 맞춰 영수증 조각들의 transform/opacity 만 직접 기록한다.
 * 펼친 상태(0)의 값은 expense-summary-header.css 의 정적 스타일과 같다.
 */
function applySummaryProgress(parts: SummaryParts, scrollY: number) {
  const p = smoothstep(clamp01(scrollY / SETTLE_DISTANCE));
  const q = clamp01((scrollY - TEAR_START) / TEAR_DISTANCE);
  const each = (name: string, apply: (element: HTMLElement) => void) => parts.get(name)?.forEach(apply);

  // 윗부분 영수증: 띠 위로 천공선이 삐져나오기 전에(~119px) 사라진다.
  each("top", (element) => { element.style.opacity = num(clamp01((116 - scrollY) / 14)); });
  each("local", (element) => { element.style.opacity = num(Math.max(0, 1 - p * 2)); });
  each("notch", (element) => { element.style.opacity = num(Math.max(0, 1 - q * 4)); });

  // 정산 스텁: 천공선에서 떨어져 나가며 살짝 들리고 회전하며 페이드아웃한다.
  each("stub", (element) => {
    element.style.transform = `translate3d(0, ${num(q * -8)}px, 0) rotate(${num(q * -2.4)}deg)`;
    element.style.opacity = num(Math.max(0, 1 - q * 1.2));
  });
  each("teeth", (element) => { element.style.opacity = num(q); });

  // 띠 자체는 sticky 래퍼가 브라우저 레벨에서 고정한다. 여기서는 종이 질감과 바탕만 서서히 드러낸다.
  each("ground", (element) => { element.style.opacity = num(p); });
  each("chrome", (element) => { element.style.opacity = num(p); });
  each("brand", (element) => { element.style.opacity = num(Math.max(0, 1 - p * 4)); });
  each("chip", (element) => { element.style.opacity = num(clamp01((p - 0.45) * 2)); });

  // 지갑 아이콘과 총액은 같은 진행도로 수직으로만 올라간다. (아이콘이 금액 바로 왼쪽에 있어 서로 겹치지 않는다.)
  each("icon", (element) => { element.style.transform = `translate3d(0, ${num((1 - p) * ICON_AMOUNT_RISE)}px, 0)`; });
  each("amount", (element) => {
    element.style.transform = `translate3d(${AMOUNT_OFFSET_X}px, ${num((1 - p) * ICON_AMOUNT_RISE)}px, 0) scale(${num(1 - p * 0.44)})`;
  });
}

interface ExpenseSummaryHeaderProps {
  expenses: Expense[];
  scrollRef: RefObject<HTMLElement | null>;
  scrollTrackingEnabled?: boolean;
}

export function ExpenseSummaryHeader({ expenses, scrollRef, scrollTrackingEnabled = true }: ExpenseSummaryHeaderProps) {
  const summary = useMemo(() => summarizeExpenses(expenses), [expenses]);
  const reduceMotion = useReducedMotion();
  const rootRef = useRef<HTMLDivElement>(null);
  const partsRef = useRef<SummaryParts>(new Map());
  const scrollYRef = useRef(0);

  useScrollProgress(scrollRef, {
    enabled: scrollTrackingEnabled && !reduceMotion,
    distance: SUMMARY_PIN_DISTANCE,
    onProgress: (scrollY) => {
      scrollYRef.current = scrollY;
      applySummaryProgress(partsRef.current, scrollY);
    },
  });

  // 정산 칩처럼 조건부로 그려지는 조각이 생기거나 사라질 때를 위해, 렌더 직후 조각을 다시 모으고 현재 진행도를 적용한다.
  useLayoutEffect(() => {
    const parts: SummaryParts = new Map();
    rootRef.current?.querySelectorAll<HTMLElement>("[data-part]").forEach((element) => {
      const name = element.dataset.part ?? "";
      parts.set(name, [...(parts.get(name) ?? []), element]);
    });
    partsRef.current = parts;
    applySummaryProgress(parts, scrollYRef.current);
  });

  const settlement = summary.settlement;

  return (
    // display: contents 루트는 박스를 만들지 않아, 아래 두 조각이 모두 스크롤 컨테이너의 직계 자식처럼 동작한다.
    // (띠의 sticky 가 목록 전체 길이에 걸쳐 유지되려면 그래야 한다.)
    <div ref={rootRef} style={{ display: "contents" }}>
      <div className="expense-summary-pin mx-auto w-full max-w-lg font-mono text-slate-900 dark:text-slate-100">
        <div aria-hidden className="expense-summary-ground" data-part="ground" />
        <div className="expense-summary-band">
          <div aria-hidden className="expense-summary-band-chrome" data-part="chrome" />
          <span
            aria-hidden
            className="expense-summary-icon grid size-7 place-items-center rounded-lg bg-slate-100 text-sky-700 dark:bg-white/10 dark:text-sky-300"
            data-part="icon"
          >
            <WalletIcon aria-hidden="true" size={14} />
          </span>
          <div className="expense-summary-band-row">
            <div className="expense-summary-brand-text" data-part="brand">
              <p className="truncate text-[9px] font-bold uppercase leading-[11px] tracking-[0.22em] text-slate-400">
                Monogatari Trip Ledger
              </p>
              <p className="truncate font-sans text-xs font-extrabold leading-4 tracking-[-0.01em]">여행 지출</p>
            </div>
            {settlement && (
              <div aria-hidden className="expense-summary-chip text-[11px] font-extrabold" data-part="chip">
                <SettlementPerson person={settlement.from} showName={false} />
                <SettlementArrow animated={false} />
                <SettlementPerson person={settlement.to} showName={false} />
                <span className="ml-0.5 text-[13px] font-black tabular-nums">
                  <AnimatedKrw value={settlement.amount} />
                </span>
              </div>
            )}
            <p className="expense-summary-count">{summary.count}건</p>
          </div>
          <p className="expense-summary-amount text-[32px] font-black tracking-[-0.04em] tabular-nums text-slate-900 dark:text-white" data-part="amount">
            <AnimatedKrw value={summary.totalKrw} />
          </p>
        </div>
      </div>

      <header
        aria-label="여행 지출 요약"
        className="expense-summary mx-auto w-full max-w-lg px-4 pb-1.5 pt-2"
        data-motion={reduceMotion ? "reduced" : undefined}
      >
        <div className="expense-summary-sheet font-mono text-slate-900 dark:text-slate-100">
          <div className="expense-summary-top" data-part="top">
            <p className="expense-summary-local tabular-nums text-slate-500" data-part="local">
              <AnimatedLocal value={summary.totalLocal} />
            </p>
          </div>
          <span aria-hidden className="expense-summary-notch expense-summary-notch-left" data-part="notch" />
          <span aria-hidden className="expense-summary-notch expense-summary-notch-right" data-part="notch" />

          <div className="expense-summary-stub" data-part="stub">
            <span aria-hidden className="expense-summary-stub-teeth" data-part="teeth" />
            <p className="expense-summary-settle-copy text-slate-400">Current Settlement</p>
            <div className="expense-summary-settle-row">
              {settlement ? (
                <>
                  <div className="flex items-center gap-1.5 text-[11px] font-extrabold">
                    <SettlementPerson person={settlement.from} />
                    <SettlementArrow animated={!reduceMotion} />
                    <SettlementPerson person={settlement.to} />
                  </div>
                  <p className="expense-summary-settle-krw">
                    <AnimatedKrw value={settlement.amount} />
                  </p>
                </>
              ) : (
                <p className="font-sans text-[11px] font-bold text-slate-500">정산할 금액이 없어요</p>
              )}
            </div>
          </div>
        </div>
      </header>
    </div>
  );
}

function SettlementArrow({ animated }: { animated: boolean }) {
  const move = animated ? { x: [0, 3, 0] } : { x: 0 };
  const transition = animated ? { duration: 1.15, ease: "easeInOut" as const, repeat: Infinity } : undefined;

  return (
    <svg
      aria-hidden="true"
      className="shrink-0 text-slate-400"
      fill="none"
      height="12"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth="2.25"
      viewBox="0 0 24 24"
      width="12"
    >
      <motion.path animate={move} d="M4 12h14" initial={false} transition={transition} />
      <motion.path animate={move} d="m13 6 7 6-7 6" initial={false} transition={transition} />
    </svg>
  );
}

function SettlementPerson({ person, showName = true }: { person: ExpensePerson; showName?: boolean }) {
  const meta = EXPENSE_PERSON_META[person];
  return (
    <span className="inline-flex items-center gap-1">
      <Avatar className="!size-4 shrink-0 ring-1 ring-white dark:ring-slate-900" color={person === "gahyun" ? "accent" : "success"} size="sm">
        <AvatarImage alt="" src={meta.image} />
        <AvatarFallback>{person === "gahyun" ? "G" : "M"}</AvatarFallback>
      </Avatar>
      {showName && <span className="expense-summary-avatar-names font-sans">{meta.label}</span>}
    </span>
  );
}
