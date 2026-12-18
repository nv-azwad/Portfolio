// Draws the particle field with plain WebGL: one instanced quad per particle, the pointer trail
// as a small texture read in the vertex shader, and the same camera the three.js version used
// (50 degree field of view, standing back 300 units), so the look matches exactly.
import { FRAG, VERT } from "../shaders";
import { createContext, createProgram, perspective, scaleAndStandBack, type GL, type Instancing } from "./glCore";
import type { ParticleData } from "./particleData";
import type { TouchTrail } from "./TouchTrail";

const FOV = 50;
const NEAR = 1;
const FAR = 10000;
const CAMERA_Z = 300;
/** The height of the visible field at the particles' depth, in world units. */
const FOV_HEIGHT = 2 * Math.tan((FOV * Math.PI) / 360) * CAMERA_Z;

const QUAD_POSITIONS = new Float32Array([-0.5, 0.5, 0, 0.5, 0.5, 0, -0.5, -0.5, 0, 0.5, -0.5, 0]);
const QUAD_UVS = new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]);
const QUAD_INDEX = new Uint16Array([0, 2, 1, 2, 3, 1]);

export interface Look {
  readonly color: [number, number, number];
  readonly midColor: [number, number, number];
  readonly hotColor: [number, number, number];
  readonly whiteHot: [number, number, number];
  readonly drift: number;
}

/** The values the intro animates; everything else is fixed per build. */
export interface Motion {
  time: number;
  random: number;
  depth: number;
  size: number;
}

export class ParticleRenderer {
  private readonly gl: GL;
  private readonly instancing: Instancing;
  private readonly program: WebGLProgram;
  private readonly buffers: WebGLBuffer[] = [];
  private readonly texture: WebGLTexture;
  private readonly uniforms: Record<string, WebGLUniformLocation | null>;
  private readonly count: number;
  private readonly sampleHeight: number;
  private projection = perspective(FOV, 1, NEAR, FAR);
  private modelView = scaleAndStandBack(1, CAMERA_Z);

  constructor(
    private readonly canvas: HTMLCanvasElement,
    particles: ParticleData,
    sample: { width: number; height: number },
    private readonly trail: TouchTrail,
    look: Look,
  ) {
    const { gl, instancing } = createContext(canvas);
    this.gl = gl;
    this.instancing = instancing;
    this.program = createProgram(gl, VERT, FRAG);
    this.count = particles.count;
    this.sampleHeight = sample.height;
    gl.useProgram(this.program);

    const names = ["modelViewMatrix", "projectionMatrix", "uTime", "uRandom", "uDepth", "uSize", "uTextureSize", "uTouch", "uColor", "uMidColor", "uHotColor", "uWhiteHot", "uDrift"];
    this.uniforms = Object.fromEntries(names.map((name) => [name, gl.getUniformLocation(this.program, name)]));

    this.attribute("position", QUAD_POSITIONS, 3, 0);
    this.attribute("uv", QUAD_UVS, 2, 0);
    this.attribute("pindex", particles.indices, 1, 1);
    this.attribute("offset", particles.offsets, 3, 1);
    this.attribute("angle", particles.angles, 1, 1);
    this.attribute("grey", particles.greys, 1, 1);
    const indexBuffer = this.newBuffer();
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, indexBuffer);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, QUAD_INDEX, gl.STATIC_DRAW);

    const texture = gl.createTexture();
    if (!texture) throw new Error("Could not create a texture");
    this.texture = texture;
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.uniform1i(this.uniforms.uTouch, 0);

    gl.uniform2f(this.uniforms.uTextureSize, sample.width, sample.height);
    gl.uniform3fv(this.uniforms.uColor, look.color);
    gl.uniform3fv(this.uniforms.uMidColor, look.midColor);
    gl.uniform3fv(this.uniforms.uHotColor, look.hotColor);
    gl.uniform3fv(this.uniforms.uWhiteHot, look.whiteHot);
    gl.uniform1f(this.uniforms.uDrift, look.drift);

    // Straight alpha out of the shader, blended as three.js's normal blending does.
    gl.disable(gl.DEPTH_TEST);
    gl.enable(gl.BLEND);
    gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.clearColor(0, 0, 0, 0);
  }

  /** Matches the drawing buffer to the canvas's CSS size and fits the field to its height. */
  setSize(cssWidth: number, cssHeight: number, pixelRatio: number): void {
    const width = Math.max(1, Math.round(cssWidth * pixelRatio));
    const height = Math.max(1, Math.round(cssHeight * pixelRatio));
    if (this.canvas.width !== width) this.canvas.width = width;
    if (this.canvas.height !== height) this.canvas.height = height;
    this.projection = perspective(FOV, cssWidth / Math.max(1, cssHeight), NEAR, FAR);
    this.modelView = scaleAndStandBack(FOV_HEIGHT / this.sampleHeight, CAMERA_Z);
  }

  render(motion: Motion): void {
    const { gl, uniforms } = this;
    if (gl.isContextLost()) return;
    if (this.trail.dirty) {
      gl.bindTexture(gl.TEXTURE_2D, this.texture);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, this.trail.canvas);
      this.trail.dirty = false;
    }
    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.uniformMatrix4fv(uniforms.projectionMatrix, false, this.projection);
    gl.uniformMatrix4fv(uniforms.modelViewMatrix, false, this.modelView);
    gl.uniform1f(uniforms.uTime, motion.time);
    gl.uniform1f(uniforms.uRandom, motion.random);
    gl.uniform1f(uniforms.uDepth, motion.depth);
    gl.uniform1f(uniforms.uSize, motion.size);
    this.instancing.drawElements(gl.TRIANGLES, QUAD_INDEX.length, gl.UNSIGNED_SHORT, 0, this.count);
  }

  dispose(): void {
    const { gl } = this;
    this.buffers.forEach((buffer) => gl.deleteBuffer(buffer));
    gl.deleteTexture(this.texture);
    gl.deleteProgram(this.program);
    // Give the context back (the page keeps at most two, effects/glBudget.ts).
    gl.getExtension("WEBGL_lose_context")?.loseContext();
  }

  private newBuffer(): WebGLBuffer {
    const buffer = this.gl.createBuffer();
    if (!buffer) throw new Error("Could not create a buffer");
    this.buffers.push(buffer);
    return buffer;
  }

  private attribute(name: string, data: Float32Array, size: number, divisor: number): void {
    const { gl } = this;
    const location = gl.getAttribLocation(this.program, name);
    if (location < 0) return; // optimised away by the driver
    gl.bindBuffer(gl.ARRAY_BUFFER, this.newBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(location);
    gl.vertexAttribPointer(location, size, gl.FLOAT, false, 0, 0);
    this.instancing.divisor(location, divisor);
  }
}
