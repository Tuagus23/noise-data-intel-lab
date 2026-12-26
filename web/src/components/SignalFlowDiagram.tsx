"use client";

import { Fragment, useEffect, useRef } from "react";
import { Activity, Filter, Thermometer, Waves, type LucideIcon } from "lucide-react";
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";

const flowStages: { title: string; description: string; icon: LucideIcon }[] = [
  { title: "Referensi", description: "Suhu setelah preprocessing", icon: Thermometer },
  { title: "Tambah noise", description: "Noise Gaussian terkontrol", icon: Waves },
  { title: "Dua filter", description: "Moving Average dan Butterworth", icon: Filter },
  { title: "Evaluasi", description: "RMSE · SNR · perubahan", icon: Activity },
];

export function SignalFlowDiagram({ noiseLabel }: { noiseLabel: string }) {
  const diagramRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const diagram = diagramRef.current;
    if (!diagram || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    gsap.registerPlugin(ScrollTrigger);

    const context = gsap.context(() => {
      const connectors = gsap.utils.toArray<HTMLElement>(".process-connector")
        .filter((connector) => connector.getClientRects().length > 0);

      if (connectors.length === 0) return;

      gsap.timeline({
        scrollTrigger: {
          trigger: diagram,
          start: "top 82%",
          end: "bottom 58%",
          scrub: 0.45,
          invalidateOnRefresh: true,
        },
      }).fromTo(
        connectors,
        { scaleX: 0, transformOrigin: "left center" },
        { scaleX: 1, duration: 1, ease: "none", stagger: 0.12 },
      );
    }, diagram);

    return () => context.revert();
  }, []);

  return (
    <div ref={diagramRef} className="process-diagram" aria-label="Alur simulasi suhu">
      {flowStages.map(({ title, description, icon: Icon }, index) => (
        <Fragment key={title}>
          <div className="process-stage">
            <span className="process-symbol"><Icon size={19} /></span>
            <strong>{title}</strong>
            <small>{index === 1 ? noiseLabel : description}</small>
          </div>
          {index < flowStages.length - 1 && <span className="process-connector" aria-hidden="true" />}
        </Fragment>
      ))}
    </div>
  );
}
