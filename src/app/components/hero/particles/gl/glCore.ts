// Plain WebGL plumbing for the particle name: one context, one program, instanced quads.
// WebGL 2 where available, otherwise WebGL 1 with ANGLE_instanced_arrays. No library.

export type GL = WebGLRenderingContext | WebGL2RenderingContext;

export interface Instancing {
  divisor(location: number, divisor: number): void;
  drawElements(mode: number, count: number, type: number, offset: number, instances: number): void;
}

export interface Context {
  gl: GL;
  instancing: Instancing;
}

const CONTEXT_OPTIONS: WebGLContextAttributes = {
  alpha: true,
  antialias: false,
  depth: false,
  stencil: false,
  premultipliedAlpha: true,
  powerPreference: "low-power",
};

/** A context that can draw instanced quads and read a texture in the vertex shader, or an error. */
export function createContext(canvas: HTMLCanvasElement): Context {
  const gl2 = canvas.getContext("webgl2", CONTEXT_OPTIONS);
  if (gl2) {
    return {
      gl: gl2,
      instancing: {
        divisor: (location, divisor) => gl2.vertexAttribDivisor(location, divisor),
        drawElements: (mode, count, type, offset, instances) =>
          gl2.drawElementsInstanced(mode, count, type, offset, instances),
      },
    };
  }

  const gl1 = canvas.getContext("webgl", CONTEXT_OPTIONS);
  if (!gl1) throw new Error("WebGL unavailable");
  const ext = gl1.getExtension("ANGLE_instanced_arrays");
  if (!ext) throw new Error("Instanced drawing unavailable");
  if (gl1.getParameter(gl1.MAX_VERTEX_TEXTURE_IMAGE_UNITS) < 1) throw new Error("Vertex textures unavailable");
  return {
    gl: gl1,
    instancing: {
      divisor: (location, divisor) => ext.vertexAttribDivisorANGLE(location, divisor),
      drawElements: (mode, count, type, offset, instances) =>
        ext.drawElementsInstancedANGLE(mode, count, type, offset, instances),
    },
  };
}

function compile(gl: GL, type: number, source: string): WebGLShader {
  const shader = gl.createShader(type);
  if (!shader) throw new Error("Could not create a shader");
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS) && !gl.isContextLost()) {
    const log = gl.getShaderInfoLog(shader);
    gl.deleteShader(shader);
    throw new Error(`Shader did not compile: ${log ?? "no log"}`);
  }
  return shader;
}

/** Fragment shaders ask for highp; a GPU without it in fragments gets mediump instead. */
function fitPrecision(gl: GL, fragment: string): string {
  const high = gl.getShaderPrecisionFormat(gl.FRAGMENT_SHADER, gl.HIGH_FLOAT);
  return high && high.precision > 0 ? fragment : fragment.replace("precision highp float;", "precision mediump float;");
}

export function createProgram(gl: GL, vertex: string, fragment: string): WebGLProgram {
  const vs = compile(gl, gl.VERTEX_SHADER, vertex);
  const fs = compile(gl, gl.FRAGMENT_SHADER, fitPrecision(gl, fragment));
  const program = gl.createProgram();
  if (!program) throw new Error("Could not create a program");
  gl.attachShader(program, vs);
  gl.attachShader(program, fs);
  gl.linkProgram(program);
  gl.deleteShader(vs);
  gl.deleteShader(fs);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS) && !gl.isContextLost()) {
    const log = gl.getProgramInfoLog(program);
    gl.deleteProgram(program);
    throw new Error(`Program did not link: ${log ?? "no log"}`);
  }
  return program;
}

/** Column-major perspective matrix (vertical field of view in degrees). */
export function perspective(fovDeg: number, aspect: number, near: number, far: number): Float32Array {
  const f = 1 / Math.tan((fovDeg * Math.PI) / 360);
  return new Float32Array([
    f / aspect, 0, 0, 0,
    0, f, 0, 0,
    0, 0, (far + near) / (near - far), -1,
    0, 0, (2 * far * near) / (near - far), 0,
  ]);
}

/** Column-major model-view: a uniform x/y scale, then the camera standing back by `distance`. */
export function scaleAndStandBack(scale: number, distance: number): Float32Array {
  return new Float32Array([
    scale, 0, 0, 0,
    0, scale, 0, 0,
    0, 0, 1, 0,
    0, 0, -distance, 1,
  ]);
}
