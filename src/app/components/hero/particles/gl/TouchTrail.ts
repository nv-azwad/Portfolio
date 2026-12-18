// The pointer's trail, painted as soft radial spots onto a small offscreen canvas that the
// particle shader reads to push particles aside. Adapted from Bruno Imbrizi's "Interactive
// Particles" (Codrops); credits are in InteractiveParticlesGL.tsx. The canvas takes the
// particle field's aspect ratio, so the push stays circular on a wide name. No library: the
// renderer uploads `canvas` as a texture whenever `dirty` is set.

interface TouchPoint {
  readonly x: number;
  readonly y: number;
  readonly age: number;
  readonly force: number;
}

const WIDTH = 128;
const MAX_AGE = 120;

const easeOutSine = (t: number): number => Math.sin((t * Math.PI) / 2);

export class TouchTrail {
  readonly width = WIDTH;
  readonly height: number;
  readonly canvas: HTMLCanvasElement;
  dirty = true;
  private radius = 8;
  private trail: readonly TouchPoint[] = [];
  private readonly ctx: CanvasRenderingContext2D;

  constructor(aspect: number) {
    this.height = Math.max(16, Math.min(WIDTH, Math.round(WIDTH / aspect)));
    this.canvas = document.createElement("canvas");
    this.canvas.width = this.width;
    this.canvas.height = this.height;
    const ctx = this.canvas.getContext("2d");
    if (!ctx) throw new Error("2D canvas unavailable");
    this.ctx = ctx;
    this.clear();
  }

  /** Radius of the push, in trail pixels. */
  setRadius(radius: number): void {
    this.radius = radius;
  }

  /** x and y in 0 to 1 (y up). Force is worked out from the speed unless given. */
  addTouch(x: number, y: number, force?: number): void {
    const last = this.trail[this.trail.length - 1];
    let strength = force ?? 0;
    if (force === undefined && last) {
      const dx = last.x - x;
      const dy = last.y - y;
      strength = Math.min((dx * dx + dy * dy) * 10000, 1);
    }
    this.trail = [...this.trail, { x, y, age: 0, force: strength }];
  }

  /** Ages the trail by one frame and repaints it. Skips the repaint once the trail is empty. */
  update(): void {
    if (this.trail.length === 0) return;
    this.trail = this.trail
      .map((point) => ({ ...point, age: point.age + 1 }))
      .filter((point) => point.age <= MAX_AGE);
    this.clear();
    for (const point of this.trail) this.draw(point);
    this.dirty = true;
  }

  private clear(): void {
    this.ctx.fillStyle = "black";
    this.ctx.fillRect(0, 0, this.width, this.height);
  }

  private draw(point: TouchPoint): void {
    const x = point.x * this.width;
    const y = (1 - point.y) * this.height;
    const rise = MAX_AGE * 0.3;
    const intensity =
      (point.age < rise
        ? easeOutSine(point.age / rise)
        : easeOutSine(1 - (point.age - rise) / (MAX_AGE * 0.7))) * point.force;
    const radius = this.radius * intensity;
    if (radius <= 0.1) return;

    const gradient = this.ctx.createRadialGradient(x, y, radius * 0.25, x, y, radius);
    gradient.addColorStop(0, "rgba(255, 255, 255, 0.2)");
    gradient.addColorStop(1, "rgba(0, 0, 0, 0)");
    this.ctx.beginPath();
    this.ctx.fillStyle = gradient;
    this.ctx.arc(x, y, radius, 0, Math.PI * 2);
    this.ctx.fill();
  }
}
