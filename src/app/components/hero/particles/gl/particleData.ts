// Turning a source (a canvas, an ImageBitmap or an image URL) into per-particle data.

export type ParticleSource = string | HTMLCanvasElement | ImageBitmap;

export interface Sample {
  readonly width: number;
  readonly height: number;
  readonly data: Uint8ClampedArray;
}

export interface ParticleData {
  readonly count: number;
  readonly indices: Float32Array;
  readonly offsets: Float32Array;
  readonly angles: Float32Array;
  readonly greys: Float32Array;
}

export function sampleSource(
  image: CanvasImageSource & { width: number; height: number },
  maxDimension: number | null,
): Sample {
  const longest = Math.max(image.width, image.height);
  const factor = maxDimension && longest > maxDimension ? maxDimension / longest : 1;
  const width = Math.max(1, Math.round(image.width * factor));
  const height = Math.max(1, Math.round(image.height * factor));
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) throw new Error("2D canvas unavailable");
  ctx.drawImage(image, 0, 0, width, height);
  return { width, height, data: ctx.getImageData(0, 0, width, height).data };
}

export function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.decoding = "async";
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`Could not load ${url}`));
    img.src = url;
  });
}

export async function readSource(source: ParticleSource, maxDimension: number): Promise<Sample> {
  return typeof source === "string" ? sampleSource(await loadImage(source), maxDimension) : sampleSource(source, null);
}

/** One particle per pixel brighter than `threshold`; grey is kept per particle, so no image texture. */
export function buildParticles({ width, height, data }: Sample, threshold: number): ParticleData {
  let count = 0;
  for (let i = 0; i < width * height; i++) if (data[i * 4] > threshold) count++;

  // Float32, not Uint16: a large name can have more than 65,535 particles.
  const indices = new Float32Array(count);
  const offsets = new Float32Array(count * 3);
  const angles = new Float32Array(count);
  const greys = new Float32Array(count);
  for (let i = 0, j = 0; i < width * height; i++) {
    if (data[i * 4] <= threshold) continue;
    offsets[j * 3] = i % width;
    offsets[j * 3 + 1] = height - 1 - Math.floor(i / width); // y up, bottom row first
    indices[j] = i;
    angles[j] = Math.random() * Math.PI;
    greys[j] = (data[i * 4] * 0.21 + data[i * 4 + 1] * 0.71 + data[i * 4 + 2] * 0.07) / 255;
    j++;
  }
  return { count, indices, offsets, angles, greys };
}

/** "#rrggbb" as 0 to 1 floats, untouched: the shader writes them straight to the screen. */
export function hexToRgb(hex: string): [number, number, number] {
  const value = parseInt(hex.replace("#", "").slice(0, 6), 16);
  return [((value >> 16) & 255) / 255, ((value >> 8) & 255) / 255, (value & 255) / 255];
}
