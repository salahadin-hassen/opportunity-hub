import { useEffect, useState } from "react";

/** A warm API answers in about a second; past this it is starting up after a quiet spell. */
export const WAKING_AFTER_MS = 4_000;

/** True once `pending` has lasted long enough that the free API server is probably waking up. */
export function useWaking(pending: boolean): boolean {
  const [waking, setWaking] = useState(false);
  useEffect(() => {
    if (!pending) return;
    const timer = setTimeout(() => setWaking(true), WAKING_AFTER_MS);
    return () => {
      clearTimeout(timer);
      setWaking(false);
    };
  }, [pending]);
  return pending && waking;
}
