import { useEffect, useState } from 'react';
import { formatMaastrichtTime, type FormattedMaastrichtTime } from '../utilities/time';

export function useMaastrichtClock(): FormattedMaastrichtTime {
  const [clock, setClock] = useState<FormattedMaastrichtTime>(() =>
    formatMaastrichtTime(new Date())
  );

  useEffect(() => {
    const intervalId = window.setInterval(() => {
      setClock(formatMaastrichtTime(new Date()));
    }, 1000);

    return () => {
      window.clearInterval(intervalId);
    };
  }, []);

  return clock;
}
