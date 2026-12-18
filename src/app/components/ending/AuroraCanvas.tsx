import { useEffect, useRef } from "react";
import { isLiteDevice } from "../effects/useEffectGate";
import { startAurora } from "./auroraEngine";

export interface AuroraCanvasProps {
  onLive: () => void;
  onFail: () => void;
}

/** The aurora's canvas (lazy chunk). Its context is released when this unmounts. */
export default function AuroraCanvas({ onLive, onFail }: AuroraCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const live = useRef(onLive);
  const fail = useRef(onFail);
  live.current = onLive;
  fail.current = onFail;

  useEffect(() => {
    const canvas = canvasRef.current;
    const container = canvas?.parentElement;
    if (!canvas || !container) return;
    const style = getComputedStyle(container);
    const engine = startAurora(canvas, container, {
      lite: isLiteDevice(),
      colour1: style.getPropertyValue("--aurora-colour-1"),
      colour2: style.getPropertyValue("--aurora-colour-2"),
      onLive: () => live.current(),
      onFail: () => fail.current(),
    });
    if (!engine) {
      fail.current();
      return;
    }
    return () => engine.destroy();
  }, []);

  return <canvas ref={canvasRef} className="ending__canvas" />;
}
