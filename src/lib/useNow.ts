"use client";

import { useEffect, useState } from "react";

/** 1분마다 갱신되는 현재 시각 (지난 일정, D-day 계산용) */
export function useNow() {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 60_000);
    return () => clearInterval(t);
  }, []);
  return now;
}
