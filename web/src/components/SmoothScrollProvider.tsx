"use client";

import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import Lenis from "lenis";
import { MotionConfig } from "motion/react";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, type ReactNode } from "react";

type ScrollTarget = string | HTMLElement;

type SmoothScrollContextValue = {
  scrollTo: (target: ScrollTarget) => void;
};

const SmoothScrollContext = createContext<SmoothScrollContextValue | null>(null);

export function SmoothScrollProvider({ children }: { children: ReactNode }) {
  const lenisRef = useRef<Lenis | null>(null);

  const scrollTo = useCallback((target: ScrollTarget) => {
    const lenis = lenisRef.current;
    if (lenis) {
      lenis.scrollTo(target, { offset: -84 });
      return;
    }

    const element = typeof target === "string" ? document.querySelector<HTMLElement>(target) : target;
    element?.scrollIntoView({ behavior: "auto" });
  }, []);

  useEffect(() => {
    gsap.registerPlugin(ScrollTrigger);

    const lenis = new Lenis({
      anchors: { offset: -84 },
      autoRaf: false,
      lerp: 0.12,
      prevent: (node) => node.closest(".table-wrap") !== null,
      respectReducedMotion: true,
    });
    lenisRef.current = lenis;

    const unsubscribeScroll = lenis.on("scroll", () => ScrollTrigger.update());
    const updateLenis = (time: number) => lenis.raf(time * 1000);
    gsap.ticker.add(updateLenis);
    gsap.ticker.lagSmoothing(0);

    return () => {
      gsap.ticker.remove(updateLenis);
      unsubscribeScroll();
      lenis.destroy();
      lenisRef.current = null;
    };
  }, []);

  const contextValue = useMemo(() => ({ scrollTo }), [scrollTo]);

  return (
    <SmoothScrollContext.Provider value={contextValue}>
      <MotionConfig reducedMotion="user">{children}</MotionConfig>
    </SmoothScrollContext.Provider>
  );
}

export function useSmoothScroll() {
  const context = useContext(SmoothScrollContext);
  if (!context) throw new Error("useSmoothScroll harus digunakan di dalam SmoothScrollProvider.");
  return context;
}
