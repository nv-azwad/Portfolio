/**
 * The About portrait's two layers, made once by scripts/make-portrait.py from the same crop.
 * If the shipped photo changes, rerun the script and copy its printed size and face point here.
 */
export const PORTRAIT = {
  photo: "/assets/about/portrait.webp",
  tritone: "/assets/about/portrait-tritone.webp",
  width: 640,
  height: 800,
  alt: "Azwad Jilani in a graduation gown and sunglasses, standing among trees on a university campus.",
  /** Where the lens settles: the face, as fractions of the frame. */
  face: { x: 0.435, y: 0.255 },
  /** Where the lens starts its glide as the figure scrolls into view. */
  start: { x: 0.84, y: 0.78 },
} as const;
