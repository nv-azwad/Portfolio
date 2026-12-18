import { lazy, Suspense, useCallback, useRef, useState, type ComponentType, type ReactNode } from "react";
import { useEffectGate } from "../effects/useEffectGate";
import { useGLLease } from "../effects/glBudget";
import type { AuroraCanvasProps } from "./AuroraCanvas";
import "./ending.css";

const AuroraCanvas = lazy<ComponentType<AuroraCanvasProps>>(() =>
  import("./AuroraCanvas").catch(() => ({ default: () => null })),
);

/**
 * The closing band: the aurora (after React Bits' Soft Aurora, in WebGL 2) over the deepest
 * ground, with the way back up and the copyright line at its foot. The band always has the
 * same size; the CSS gradient of the same colours stays behind the canvas, and is all there is
 * with reduced motion, without WebGL 2, when the budget has no room or when the device is slow.
 */
export function AuroraEnding({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const [failed, setFailed] = useState(false);
  const [live, setLive] = useState(false);
  const gated = useEffectGate(ref, "50% 0px");
  const leased = useGLLease(ref, gated && !failed);
  const onLive = useCallback(() => setLive(true), []);
  const onFail = useCallback(() => {
    setFailed(true);
    setLive(false);
  }, []);
  const show = gated && leased && !failed;

  return (
    <div ref={ref} className="ending" data-live={(show && live) || undefined}>
      <div className="ending__sky" aria-hidden="true">
        {show ? (
          <Suspense fallback={null}>
            <AuroraCanvas onLive={onLive} onFail={onFail} />
          </Suspense>
        ) : null}
      </div>
      <div className="ending__foot">{children}</div>
    </div>
  );
}
