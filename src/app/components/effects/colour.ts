/** "#rrggbb" to [r, g, b] in 0..1 for a shader uniform, or the fallback's when it does not parse. */
export function hexToRgb(hex: string, fallback: string): [number, number, number] {
  const match = /^#?([0-9a-f]{6})$/i.exec(hex.trim()) ?? /^#?([0-9a-f]{6})$/i.exec(fallback);
  const full = match ? match[1] : "ffffff";
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(full.slice(i, i + 2), 16) / 255);
  return [r, g, b];
}
