import { useCallback, useEffect, useRef, useState } from "react";
import type { Run } from "./data";

const reducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Plays a run from its first epoch start to its last epoch end. Returns the current replay time. */
export function useReplay(run: Run | undefined) {
  const [t, setT] = useState(0);
  const [playing, setPlaying] = useState(false);
  const frame = useRef(0);

  const replay = useCallback(() => {
    if (!run) return;
    cancelAnimationFrame(frame.current);
    if (reducedMotion()) {
      setT(run.t1);
      setPlaying(false);
      return;
    }
    const duration = Math.max(4500, run.epochs.length * 1700);
    const start = performance.now();
    setPlaying(true);
    const step = (now: number) => {
      const k = Math.min(1, (now - start) / duration);
      setT(run.t0 + k * (run.t1 - run.t0));
      if (k < 1) frame.current = requestAnimationFrame(step);
      else setPlaying(false);
    };
    setT(run.t0);
    frame.current = requestAnimationFrame(step);
  }, [run]);

  useEffect(() => {
    replay();
    return () => cancelAnimationFrame(frame.current);
  }, [replay]);

  useEffect(() => {
    document.body.classList.toggle("playing", playing);
  }, [playing]);

  return { t: run ? Math.max(t, run.t0) : 0, playing, replay };
}
