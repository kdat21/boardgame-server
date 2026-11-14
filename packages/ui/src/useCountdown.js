import { useEffect, useRef, useState } from 'react';

/**
 * Seconds remaining until `deadline` (epoch ms). Calls `onExpire` once per
 * deadline while `active`.
 */
export function useCountdown(deadline, active, onExpire) {
  const [now, setNow] = useState(Date.now());
  const fired = useRef(null);
  const expire = useRef(onExpire);
  expire.current = onExpire;

  useEffect(() => {
    if (!active || !deadline) return undefined;
    setNow(Date.now());
    const id = setInterval(() => {
      const t = Date.now();
      setNow(t);
      if (t >= deadline && fired.current !== deadline) {
        fired.current = deadline;
        expire.current?.();
      }
    }, 250);
    return () => clearInterval(id);
  }, [active, deadline]);

  return deadline ? Math.max(0, Math.ceil((deadline - now) / 1000)) : 0;
}
