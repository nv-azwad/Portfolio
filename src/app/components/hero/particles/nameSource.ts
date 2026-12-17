/**
 * Draws the hero name, as the browser has laid it out, white on black onto an offscreen canvas
 * that covers the particle host. Each character is drawn at the position the browser gave it
 * (measured with a Range), so kerning, tracking and the line break all match the real h1 and
 * the particles land exactly where the text was.
 */

export interface NameSource {
  canvas: HTMLCanvasElement;
  /** Sample pixels per CSS pixel. */
  scale: number;
}

/** Thinnest Gloock stroke, as a fraction of the font size (measured on the hairlines). */
const HAIRLINE_EM = 0.028;
/** Sample pixels each hairline must span to survive as particles. */
const MIN_HAIRLINE_SAMPLES = 2.4;
const MIN_SCALE = 0.5;
const MAX_SCALE = 1;

/** Fewer samples for big type on wide screens, more for small type on phones. */
export function sampleScale(fontSizePx: number): number {
  const scale = MIN_HAIRLINE_SAMPLES / (HAIRLINE_EM * fontSizePx);
  return Math.min(MAX_SCALE, Math.max(MIN_SCALE, scale));
}

/**
 * The particle host is the name's box grown by `bleedEm` on every side (the CSS sets the same
 * inset), so particles have room to scatter without being clipped.
 */
export function drawNameSource(nameEl: HTMLElement, bleedEm: number): NameSource {
  const style = getComputedStyle(nameEl);
  const fontSize = parseFloat(style.fontSize);
  const scale = sampleScale(fontSize);
  const bleed = bleedEm * fontSize;
  const box = nameEl.getBoundingClientRect();
  const hostRect = { left: box.left - bleed, top: box.top - bleed, width: box.width + 2 * bleed, height: box.height + 2 * bleed };

  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(hostRect.width * scale));
  canvas.height = Math.max(1, Math.round(hostRect.height * scale));
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("2D canvas unavailable");

  ctx.fillStyle = "#000";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = "#fff";
  ctx.font = `${style.fontWeight} ${fontSize * scale}px ${style.fontFamily}`;
  ctx.textBaseline = "alphabetic";
  const ascent = ctx.measureText("A").fontBoundingBoxAscent;

  const range = document.createRange();
  // The particle host holds only a canvas, so every text node here is part of the name.
  const walker = document.createTreeWalker(nameEl, NodeFilter.SHOW_TEXT);

  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const text = node.textContent ?? "";
    for (let i = 0; i < text.length; i++) {
      if (text[i].trim() === "") continue;
      range.setStart(node, i);
      range.setEnd(node, i + 1);
      const rect = range.getBoundingClientRect();
      const x = (rect.left - hostRect.left) * scale;
      const y = (rect.top - hostRect.top) * scale + ascent;
      ctx.fillText(text[i], x, y);
    }
  }
  range.detach();

  return { canvas, scale };
}
