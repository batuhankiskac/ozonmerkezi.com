"use client";

import { useEffect, useSyncExternalStore } from "react";
import styles from "@/app/admin/layout.module.css";

// The admin layout is not rendered again when moving between pages, so its count
// went stale next to the one in the article tabs. The latest count wins.
let latest: number | null = null;
const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function useReportedCount(count: number, readAt?: number) {
  useEffect(() => {
    latest = count;
    listeners.forEach((listener) => listener());
  }, [count, readAt]);
}

export function ReportPendingCount({ count }: { count: number }) {
  useReportedCount(count);
  return null;
}

// readAt tells a new reading apart from an old one with the same number.
export default function PendingCount({ count, readAt }: { count: number; readAt: number }) {
  useReportedCount(count, readAt);
  const shown = useSyncExternalStore(
    subscribe,
    () => latest ?? count,
    () => count,
  );
  if (shown <= 0) return null;
  return (
    <span className={styles.count} aria-label={`${shown} onay bekleyen makale`}>
      {shown}
    </span>
  );
}
