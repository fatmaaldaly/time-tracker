import { useEffect, useState } from "react";

/**
 * The current time in ms, ticking every second while `active`. `offsetMs` shifts the phone's clock
 * onto the server's (see serverOffsetMs), so every timer agrees with the times the server records.
 */
export function useNow(offsetMs = 0, active = true): number {
  const [phoneNow, setPhoneNow] = useState(() => Date.now());

  useEffect(() => {
    if (!active) return undefined;
    const timer = setInterval(() => setPhoneNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [active]);

  return phoneNow + offsetMs;
}
