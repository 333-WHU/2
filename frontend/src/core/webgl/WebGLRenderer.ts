import type { Viewer } from "cesium";

import type { BufferStrategy, RendererViewId } from "../../app/types";
import { clampViewport, createCameraFrameState } from "../rendering/math";
import type {
  RenderProxyObject,
  RendererDebugOptions,
  RendererFrameStats,
  ScheduledInstance,
} from "../rendering/types";
import { CpuCulling } from "./CpuCulling";
import { CpuLod } from "./CpuLod";


interface WebGLRendererOptions {
  canvas: HTMLCanvasElement;
  viewer: Viewer;
  viewId: RendererViewId;
  debugOptions: RendererDebugOptions;
  onStats: (viewId: RendererViewId, stats: RendererFrameStats & { bufferStrategy: BufferStrategy }) => void;
  onLog: (message: string, level?: "info" | "success" | "warning" | "error") => void;
}


const VERTEX_SHADER_SOURCE = `#version 300 es
precision highp float;
layout(location = 0) in vec3 a_position;
layout(location = 1) in float a_size;
layout(location = 2) in vec4 a_color;
out vec4 v_color;
void main() {
  v_color = a_color;
  gl_Position = vec4(a_position, 1.0);
  gl_PointSize = a_size;
}
`;

const FRAGMENT_SHADER_SOURCE = `#version 300 es
precision highp float;
in vec4 v_color;
out vec4 outColor;
uniform float u_debugBounds;
void main() {
  vec2 coord = gl_PointCoord * 2.0 - 1.0;
  float dist = dot(coord, coord);
  if (u_debugBounds < 0.5 && dist > 1.0) {
    discard;
  }

  float border = max(abs(coord.x), abs(coord.y));
  vec3 color = v_color.rgb;
  if (u_debugBounds > 0.5 && border > 0.85) {
    color = mix(color, vec3(1.0), 0.4);
  }

  outColor = vec4(color, v_color.a);
}
`;


function createShader(gl: WebGL2RenderingContext, type: number, source: string) {
  const shader = gl.createShader(type);
  if (!shader) {
    throw new Error("Failed to allocate shader.");
  }

  gl.shaderSource(shader, source);
  gl.compileShader(shader);

  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    const error = gl.getShaderInfoLog(shader) || "Unknown shader error";
    gl.deleteShader(shader);
    throw new Error(error);
  }

  return shader;
}


function createProgram(gl: WebGL2RenderingContext) {
  const vertexShader = createShader(gl, gl.VERTEX_SHADER, VERTEX_SHADER_SOURCE);
  const fragmentShader = createShader(gl, gl.FRAGMENT_SHADER, FRAGMENT_SHADER_SOURCE);
  const program = gl.createProgram();

  if (!program) {
    throw new Error("Failed to allocate WebGL program.");
  }

  gl.attachShader(program, vertexShader);
  gl.attachShader(program, fragmentShader);
  gl.linkProgram(program);

  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    const error = gl.getProgramInfoLog(program) || "Unknown program link error";
    throw new Error(error);
  }

  gl.deleteShader(vertexShader);
  gl.deleteShader(fragmentShader);
  return program;
}


export class WebGLRenderer {
  private readonly gl: WebGL2RenderingContext;
  private readonly program: WebGLProgram;
  private readonly vao: WebGLVertexArrayObject;
  private readonly positionBuffer: WebGLBuffer;
  private readonly sizeBuffer: WebGLBuffer;
  private readonly colorBuffer: WebGLBuffer;
  private readonly cpuCulling = new CpuCulling();
  private readonly cpuLod = new CpuLod();
  private readonly debugUniformLocation: WebGLUniformLocation | null;
  private objects: RenderProxyObject[] = [];
  private debugOptions: RendererDebugOptions;
  private frameHandle = 0;
  private destroyed = false;
  private lastFrameTimestamp = performance.now();
  private lastStatsCommit = 0;
  private lastConsoleLogAt = 0;

  constructor(private options: WebGLRendererOptions) {
    const gl = options.canvas.getContext("webgl2", { alpha: true, antialias: true });
    if (!gl) {
      throw new Error("WebGL2 context is not available.");
    }

    this.gl = gl;
    this.program = createProgram(gl);
    const vao = gl.createVertexArray();
    const positionBuffer = gl.createBuffer();
    const sizeBuffer = gl.createBuffer();
    const colorBuffer = gl.createBuffer();

    if (!vao || !positionBuffer || !sizeBuffer || !colorBuffer) {
      throw new Error("Failed to create WebGL buffers.");
    }

    this.vao = vao;
    this.positionBuffer = positionBuffer;
    this.sizeBuffer = sizeBuffer;
    this.colorBuffer = colorBuffer;
    this.debugOptions = options.debugOptions;
    this.debugUniformLocation = gl.getUniformLocation(this.program, "u_debugBounds");

    gl.bindVertexArray(this.vao);

    gl.bindBuffer(gl.ARRAY_BUFFER, this.positionBuffer);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);

    gl.bindBuffer(gl.ARRAY_BUFFER, this.sizeBuffer);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 1, gl.FLOAT, false, 0, 0);

    gl.bindBuffer(gl.ARRAY_BUFFER, this.colorBuffer);
    gl.enableVertexAttribArray(2);
    gl.vertexAttribPointer(2, 4, gl.FLOAT, false, 0, 0);

    gl.bindVertexArray(null);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.disable(gl.DEPTH_TEST);

    this.options.onLog(`WebGL baseline renderer ready for ${this.options.viewId}.`, "success");
  }

  setDataset(objects: RenderProxyObject[]) {
    this.objects = objects;
  }

  setDebugOptions(debugOptions: RendererDebugOptions) {
    this.debugOptions = debugOptions;
  }

  start() {
    if (this.frameHandle !== 0) {
      return;
    }

    const frame = () => {
      if (this.destroyed) {
        return;
      }

      this.renderFrame();
      this.frameHandle = window.requestAnimationFrame(frame);
    };

    this.frameHandle = window.requestAnimationFrame(frame);
  }

  private uploadInstances(instances: ScheduledInstance[]) {
    const positions = new Float32Array(instances.length * 3);
    const sizes = new Float32Array(instances.length);
    const colors = new Float32Array(instances.length * 4);

    instances.forEach((instance, index) => {
      positions[index * 3 + 0] = instance.ndcX;
      positions[index * 3 + 1] = instance.ndcY;
      positions[index * 3 + 2] = instance.ndcZ;
      sizes[index] = instance.pointSize;
      colors.set(instance.color, index * 4);
    });

    const gl = this.gl;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.positionBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, positions, gl.DYNAMIC_DRAW);

    gl.bindBuffer(gl.ARRAY_BUFFER, this.sizeBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, sizes, gl.DYNAMIC_DRAW);

    gl.bindBuffer(gl.ARRAY_BUFFER, this.colorBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, colors, gl.DYNAMIC_DRAW);
  }

  private renderFrame() {
    const gl = this.gl;
    const { width, height } = clampViewport(this.options.canvas);
    const cameraState = createCameraFrameState(this.options.viewer, width, height);
    const frameStart = performance.now();
    const culling = this.cpuCulling.execute(this.objects, cameraState, this.debugOptions.rules);
    const lodSelection = this.cpuLod.execute(culling.candidates, this.debugOptions);
    const scheduleTime = performance.now() - frameStart;

    this.uploadInstances(lodSelection.scheduled);

    gl.viewport(0, 0, width, height);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.useProgram(this.program);
    gl.bindVertexArray(this.vao);
    gl.uniform1f(this.debugUniformLocation, this.debugOptions.showBoundingBoxes ? 1 : 0);
    gl.drawArrays(gl.POINTS, 0, lodSelection.scheduled.length);
    gl.bindVertexArray(null);

    const now = performance.now();
    const frameTimeMs = now - this.lastFrameTimestamp;
    this.lastFrameTimestamp = now;
    const fps = frameTimeMs > 0 ? 1000 / frameTimeMs : 0;
    const cpuTimeMs = scheduleTime;
    const gpuTimeMs = Math.max(0.2, frameTimeMs - cpuTimeMs);
    const objectCount = this.objects.length;
    const bufferUpdateBytes = lodSelection.scheduled.length * (3 * 4 + 1 * 4 + 4 * 4);
    const memoryMb = (objectCount * 48 + bufferUpdateBytes + 3 * 256) / (1024 * 1024);

    if (this.debugOptions.emitConsoleLogs && now - this.lastConsoleLogAt > 2000) {
      this.lastConsoleLogAt = now;
      console.info(
        `[WebGLRenderer:${this.options.viewId}] fps=${fps.toFixed(1)} visible=${culling.visibleCount} hiddenRules=${culling.hiddenByRulesCount} drawCalls=${lodSelection.scheduled.length > 0 ? 1 : 0} cpuSchedule=${scheduleTime.toFixed(2)}ms`,
      );
    }

    if (now - this.lastStatsCommit > 140) {
      this.lastStatsCommit = now;
      this.options.onStats(this.options.viewId, {
        fps: Number(fps.toFixed(1)),
        visibleCount: culling.visibleCount,
        culledCount: culling.culledCount,
        hiddenByRulesCount: culling.hiddenByRulesCount,
        hiddenByTypeCount: culling.hiddenByTypeCount,
        hiddenByImportanceCount: culling.hiddenByImportanceCount,
        objectCount,
        drawCalls: lodSelection.scheduled.length > 0 ? 1 : 0,
        cpuScheduleTimeMs: Number(scheduleTime.toFixed(2)),
        cpuTimeMs: Number(cpuTimeMs.toFixed(2)),
        gpuTimeMs: Number(gpuTimeMs.toFixed(2)),
        frameTimeMs: Number(frameTimeMs.toFixed(2)),
        memoryMb: Number(memoryMb.toFixed(2)),
        compactionCount: culling.visibleCount,
        compactionRatio: objectCount > 0 ? Number(((culling.visibleCount / objectCount) * 100).toFixed(1)) : 0,
        bufferUpdateBytes,
        bufferUpdateCount: 3,
        dirtyRangeBytes: bufferUpdateBytes,
        dirtyRangeCount: 3,
        fullUploadCount: 3,
        partialUploadCount: 0,
        lod0Count: lodSelection.lod0Count,
        lod1Count: lodSelection.lod1Count,
        lod2Count: lodSelection.lod2Count,
        batchCount: lodSelection.scheduled.length > 0 ? 1 : 0,
        materialBucketCount: 1,
        geometryBucketCount: 1,
        stateChanges: lodSelection.scheduled.length > 0 ? 1 : 0,
        ringBufferDepth: 1,
        visibleListCapacity: objectCount,
        frameGraphPassCount: 2,
        pipelineCacheSize: 1,
        bindGroupCacheSize: 0,
        bufferStrategy: "queue-write",
      });
    }
  }

  destroy() {
    this.destroyed = true;

    if (this.frameHandle) {
      window.cancelAnimationFrame(this.frameHandle);
      this.frameHandle = 0;
    }

    const gl = this.gl;
    gl.deleteBuffer(this.positionBuffer);
    gl.deleteBuffer(this.sizeBuffer);
    gl.deleteBuffer(this.colorBuffer);
    gl.deleteVertexArray(this.vao);
    gl.deleteProgram(this.program);
  }
}
