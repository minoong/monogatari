"use client";

import { Skeleton } from "@heroui/react";
import "./expense-summary-header.css";

function ExpenseRowSkeleton() {
  return (
    <li className="flex min-h-[80px] items-center gap-3 py-3.5">
      <Skeleton className="size-11 shrink-0 rounded-[11px]" />
      <div className="min-w-0 flex-1 space-y-2">
        <Skeleton className="h-4 w-[74%] max-w-52 rounded-md" />
        <Skeleton className="h-3 w-[58%] max-w-40 rounded-full" />
        <div className="flex items-center gap-2 pt-0.5">
          <Skeleton className="h-3 w-14 rounded-full" />
          <Skeleton className="size-4 rounded-full" />
          <Skeleton className="h-3 w-10 rounded-full" />
        </div>
      </div>
      <div className="flex shrink-0 flex-col items-end gap-2 self-stretch py-0.5">
        <Skeleton className="h-4 w-[4.5rem] rounded-md" />
        <Skeleton className="h-3 w-12 rounded-md" />
        <Skeleton className="mt-auto h-3 w-10 rounded-full" />
      </div>
    </li>
  );
}

function ExpenseDayGroupSkeleton({ rows, fill, bordered }: { rows: number; fill?: boolean; bordered?: boolean }) {
  return (
    <section className={fill ? "flex min-h-0 flex-1 flex-col" : bordered ? "border-t border-gray-100 pt-6 dark:border-white/10" : undefined}>
      <header className="flex min-w-0 shrink-0 items-center justify-between gap-3 py-2">
        <Skeleton className="h-4 w-24 rounded-full" />
        <div className="flex items-center gap-2">
          <Skeleton className="h-3.5 w-8 rounded-full" />
          <Skeleton className="h-3.5 w-16 rounded-full" />
          <Skeleton className="h-3.5 w-14 rounded-full" />
        </div>
      </header>
      <ul className={fill ? "flex min-h-0 flex-1 flex-col divide-y divide-gray-100 dark:divide-white/10" : "divide-y divide-gray-100 dark:divide-white/10"}>
        {Array.from({ length: rows }, (_, index) => (
          <ExpenseRowSkeleton key={index} />
        ))}
        {fill && <li aria-hidden="true" className="min-h-0 flex-1" />}
      </ul>
    </section>
  );
}

function ExpenseSummarySkeleton() {
  return (
    <div aria-hidden="true" className="contents">
      <div className="expense-summary-pin mx-auto w-full max-w-lg font-mono text-slate-900 dark:text-slate-100" data-static="">
        <div className="expense-summary-band">
          <div className="expense-summary-band-row">
            <div className="expense-summary-brand-text space-y-1.5">
              <Skeleton className="h-2 w-24 rounded-full" />
              <Skeleton className="h-3.5 w-14 rounded-full" />
            </div>
            <Skeleton className="h-3.5 w-8 rounded-full" />
          </div>
          <div className="expense-summary-icon">
            <Skeleton className="size-7 rounded-lg" />
          </div>
          <div className="expense-summary-amount">
            <Skeleton className="h-8 w-36 rounded-lg" />
          </div>
        </div>
      </div>

      <div className="expense-summary mx-auto w-full max-w-lg shrink-0 px-4 pb-1.5 pt-2">
        <div className="expense-summary-sheet font-mono text-slate-900 dark:text-slate-100">
          <div className="expense-summary-top">
            <div className="expense-summary-local">
              <Skeleton className="h-3.5 w-20 rounded-full" />
            </div>
          </div>
          <span aria-hidden className="expense-summary-notch expense-summary-notch-left" />
          <span aria-hidden className="expense-summary-notch expense-summary-notch-right" />

          <div className="expense-summary-stub">
            <div className="expense-summary-settle-copy">
              <Skeleton className="h-2 w-24 rounded-full" />
            </div>
            <div className="expense-summary-settle-row">
              <div className="flex items-center gap-1.5">
                <Skeleton className="size-4 rounded-full" />
                <Skeleton className="h-3 w-3 rounded-full" />
                <Skeleton className="size-4 rounded-full" />
              </div>
              <Skeleton className="h-4 w-16 rounded-md" />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export function ExpenseListSkeleton() {
  return (
    <div
      aria-busy="true"
      aria-label="지출 내역 불러오는 중"
      className="mx-auto flex min-h-0 w-full min-w-0 max-w-lg flex-1 flex-col"
    >
      <ExpenseSummarySkeleton />
      <section className="flex min-h-0 flex-1 flex-col px-4 pb-4 pt-3">
        <div className="flex shrink-0 items-center gap-2">
          <Skeleton className="h-11 min-w-0 flex-1 rounded-xl" />
          <Skeleton className="size-11 shrink-0 rounded-xl" />
        </div>

        <div className="mt-6 flex min-h-0 flex-1 flex-col">
          <ExpenseDayGroupSkeleton rows={2} />
          <ExpenseDayGroupSkeleton bordered fill rows={2} />
        </div>
      </section>
    </div>
  );
}

export function ExpenseChartSkeleton() {
  return (
    <div aria-busy="true" aria-label="통계 불러오는 중" className="space-y-4">
      <Skeleton className="h-36 rounded-2xl" />
      <Skeleton className="h-64 rounded-2xl" />
      <Skeleton className="h-56 rounded-2xl" />
      <Skeleton className="h-52 rounded-2xl" />
      <Skeleton className="h-32 rounded-2xl" />
    </div>
  );
}
