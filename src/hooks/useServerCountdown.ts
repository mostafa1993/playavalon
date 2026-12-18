'use client';

/**
 * useServerCountdown — counts down what the server said was left
 * (src/lib/utils/countdown.ts). `key` names the countdown; null: none runs.
 * Returns the milliseconds left (0 once over), or null with no countdown.
 */

import { useEffect, useRef, useState } from 'react';
import { anchorDeadline, msLeft, type Deadline } from '@/lib/utils/countdown';

export function useServerCountdown(remainingMs: number | null, key: string | null): number | null {
  const deadlineRef = useRef<Deadline | null>(null);
  const [left, setLeft] = useState<number | null>(key === null ? null : remainingMs);

  useEffect(() => {
    if (remainingMs === null || key === null) {
      deadlineRef.current = null;
      setLeft(null);
      return;
    }
    const deadline = anchorDeadline(deadlineRef.current, key, remainingMs, Date.now());
    deadlineRef.current = deadline;
    const tick = () => setLeft(msLeft(deadline, Date.now()));
    tick();
    const handle = setInterval(tick, 200);
    return () => clearInterval(handle);
  }, [remainingMs, key]);

  return left;
}
