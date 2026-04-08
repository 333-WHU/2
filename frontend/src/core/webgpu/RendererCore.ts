import renderShaderSource from "./shaders/render.wgsl?raw";
import type { Viewer } from "cesium";

import type { BufferStrategy, RendererViewId } from "../../app/types";
import { clampViewport, createCameraFrameState } from "../rendering/math";
import type {
  RenderProxyObject,
  RendererDebugOptions,
  RendererFrameStats,
} from "../rendering/types";
import { BindGroupCache } from "./BindGroupCache";
import { BufferUpdateProfiler } from "./BufferUpdateProfiler";
import { DynamicBufferManager, type ManagedBufferHandle } from "./DynamicBufferManager";
import { FrameGraphLite } from "./FrameGraphLite";
import { GpuCullingSystem } from "./GpuCullingSystem";
import { GpuLodSelector } from "./GpuLodSelector";
import { GpuScheduler } from "./GpuScheduler";
import { InstanceManager } from "./InstanceManager";
import { MeshBatcher } from "./MeshBatcher";
import { PipelineCache } from "./PipelineCache";
import { VisibilityCompactionPass } from "./VisibilityCompactionPass";


interface RendererCoreOptions {
  canvas: HTMLCanvasElement;
  viewer: Viewer;
  viewId: RendererViewId;
  debugOptions: RendererDebugOptions;
  bufferStrategy: BufferStrategy;
  onStats: (viewId: RendererViewId, stats: RendererFrameStats & { bufferStrategy: BufferStrategy }) => void;
  onLog: (message: string, level?: "info" | "success" | "warning" | "error") => void;
}


function alignTo256(value: number) {
  return Math.max(256, Math.ceil(value / 256) * 256);
}


function createStorageBuffer(device: GPUDevice, label: string, size: number, usage: GPUBufferUsageFlags) {
  return device.createBuffer({
    label,
    size: alignTo256(size),
    usage,
  });
}


function strategyId(strategy: BufferStrategy) {
  switch (strategy) {
    case "staging-copy":
      return 1;
    case "double-buffer":
      return 2;
    case "triple-buffer":
      return 3;
    case "ring-buffer":
      return 4;
    default:
      return 0;
  }
}


export class RendererCore {
  private readonly profiler = new BufferUpdateProfiler();
  private readonly pipelineCache = new PipelineCache();
  private readonly bindGroupCache = new BindGroupCache();
  private readonly instanceManager = new InstanceManager();
  private readonly meshBatcher = new MeshBatcher();
  private readonly frameGraph = new FrameGraphLite();
  private cullingSystem?: GpuCullingSystem;
  private lodSelector?: GpuLodSelector;
  private compactionPass?: VisibilityCompactionPass;
  private scheduler?: GpuScheduler;
  private renderPipeline?: GPURenderPipeline;
  private renderBindGroupLayout?: GPUBindGroupLayout;
  private readonly context: GPUCanvasContext | null;
  private readonly preferredFormat?: GPUTextureFormat;
  private readonly initializePromise: Promise<void>;
  private device?: GPUDevice;
  private bufferManager?: DynamicBufferManager;
  private objectBufferHandle?: ManagedBufferHandle;
  private cameraBufferHandle?: ManagedBufferHandle;
  private visibilityBuffer?: GPUBuffer;
  private lodBuffer?: GPUBuffer;
  private visibleBuffer?: GPUBuffer;
  private counterBuffer?: GPUBuffer;
  private indirectBuffer?: GPUBuffer;
  private counterReadback?: GPUBuffer;
  private debugOptions: RendererDebugOptions;
  private frameHandle = 0;
  private destroyed = false;
  private lastFrameTime = performance.now();
  private lastStatsCommit = 0;
  private lastReadbackRequest = 0;
  private readbackPending = false;
  private lastConsoleLogAt = 0;
  private lastVisibleCount = 0;
  private lastLod0Count = 0;
  private lastLod1Count = 0;
  private lastLod2Count = 0;
  private lastHiddenByRulesCount = 0;
  private lastHiddenByTypeCount = 0;
  private lastHiddenByImportanceCount = 0;
  private lastCompactionInputCount = 0;
  private currentWidth = 0;
  private currentHeight = 0;
  private visibilityCapacity = 256;
  private lodCapacity = 256;
  private visibleCapacity = 256;

  constructor(private readonly options: RendererCoreOptions) {
    this.context = options.canvas.getContext("webgpu");
    this.preferredFormat = navigator.gpu?.getPreferredCanvasFormat?.();
    this.debugOptions = options.debugOptions;
    this.initializePromise = this.initialize();
  }

  static isSupported() {
    return typeof navigator !== "undefined" && "gpu" in navigator;
  }

  setDataset(objects: RenderProxyObject[]) {
    this.instanceManager.setObjects(objects);
  }

  setDebugOptions(debugOptions: RendererDebugOptions) {
    this.debugOptions = debugOptions;
  }

  setBufferStrategy(strategy: BufferStrategy) {
    this.bufferManager?.setStrategy(strategy);
  }

  start() {
    if (this.frameHandle !== 0) {
      return;
    }

    void this.initializePromise
      .then(() => {
        const loop = () => {
          if (this.destroyed) {
            return;
          }

          void this.renderFrame();
          this.frameHandle = window.requestAnimationFrame(loop);
        };

        this.frameHandle = window.requestAnimationFrame(loop);
      })
      .catch((error) => {
        const message = error instanceof Error ? error.message : "WebGPU initialization failed.";
        this.options.onLog(message, "error");
        console.error(error);
      });
  }

  destroy() {
    this.destroyed = true;
    if (this.frameHandle) {
      window.cancelAnimationFrame(this.frameHandle);
      this.frameHandle = 0;
    }

    this.pipelineCache.clear();
    this.bindGroupCache.clear();
    this.bufferManager?.destroy();
    this.visibilityBuffer?.destroy();
    this.lodBuffer?.destroy();
    this.visibleBuffer?.destroy();
    this.counterBuffer?.destroy();
    this.indirectBuffer?.destroy();
    this.counterReadback?.destroy();
  }

  private async initialize() {
    if (!RendererCore.isSupported()) {
      throw new Error("WebGPU is not supported in this browser.");
    }

    if (!this.context || !this.preferredFormat || !navigator.gpu) {
      throw new Error("Failed to initialize WebGPU canvas context.");
    }

    const adapter = await navigator.gpu.requestAdapter?.();
    if (!adapter) {
      throw new Error("No compatible WebGPU adapter was found.");
    }

    this.device = await adapter.requestDevice();
    this.bufferManager = new DynamicBufferManager(this.device, this.profiler, this.options.bufferStrategy);

    this.objectBufferHandle = this.bufferManager.createManagedBuffer(
      "gpu-objects",
      256,
      GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST | GPUBufferUsage.COPY_SRC,
    );
    this.cameraBufferHandle = this.bufferManager.createManagedBuffer(
      "gpu-camera",
      256,
      GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST | GPUBufferUsage.COPY_SRC,
    );

    this.visibilityBuffer = createStorageBuffer(
      this.device,
      "gpu-visibility-buffer",
      this.visibilityCapacity,
      GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST,
    );
    this.lodBuffer = createStorageBuffer(
      this.device,
      "gpu-lod-buffer",
      this.lodCapacity,
      GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST,
    );
    this.visibleBuffer = createStorageBuffer(
      this.device,
      "gpu-visible-buffer",
      this.visibleCapacity,
      GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST,
    );
    this.counterBuffer = createStorageBuffer(
      this.device,
      "gpu-counter-buffer",
      32,
      GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC | GPUBufferUsage.COPY_DST,
    );
    this.indirectBuffer = createStorageBuffer(
      this.device,
      "gpu-indirect-buffer",
      16,
      GPUBufferUsage.STORAGE | GPUBufferUsage.INDIRECT | GPUBufferUsage.COPY_DST,
    );
    this.counterReadback = createStorageBuffer(
      this.device,
      "gpu-counter-readback",
      32,
      GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ,
    );

    this.cullingSystem = new GpuCullingSystem(this.device, this.pipelineCache);
    this.lodSelector = new GpuLodSelector(this.device, this.pipelineCache);
    this.compactionPass = new VisibilityCompactionPass(this.device, this.pipelineCache);
    this.scheduler = new GpuScheduler(this.device, this.pipelineCache);

    this.renderBindGroupLayout = this.device.createBindGroupLayout({
      label: "gpu-render-bind-group-layout",
      entries: [
        { binding: 0, visibility: GPUShaderStage.VERTEX | GPUShaderStage.FRAGMENT, buffer: { type: "read-only-storage" } },
        { binding: 1, visibility: GPUShaderStage.VERTEX | GPUShaderStage.FRAGMENT, buffer: { type: "uniform" } },
      ],
    });

    this.renderPipeline = this.pipelineCache.getRenderPipeline("gpu-render-pipeline", () =>
      this.device!.createRenderPipeline({
        label: "gpu-render-pipeline",
        layout: this.device!.createPipelineLayout({ bindGroupLayouts: [this.renderBindGroupLayout!] }),
        vertex: {
          module: this.device!.createShaderModule({ code: renderShaderSource }),
          entryPoint: "vs_main",
        },
        fragment: {
          module: this.device!.createShaderModule({ code: renderShaderSource }),
          entryPoint: "fs_main",
          targets: [
            {
              format: this.preferredFormat!,
              blend: {
                color: {
                  srcFactor: "src-alpha",
                  dstFactor: "one-minus-src-alpha",
                  operation: "add",
                },
                alpha: {
                  srcFactor: "one",
                  dstFactor: "one-minus-src-alpha",
                  operation: "add",
                },
              },
            },
          ],
        },
        primitive: {
          topology: "triangle-list",
        },
      }),
    );

    this.configureContext();
    this.options.onLog("Native WebGPU renderer initialized.", "success");
  }

  private configureContext() {
    if (!this.device || !this.context || !this.preferredFormat) {
      return;
    }

    this.context.configure({
      device: this.device,
      format: this.preferredFormat,
      alphaMode: "premultiplied",
    });
  }

  private ensureStorageCapacity(objectCount: number) {
    if (!this.device) {
      return;
    }

    const requiredVisibilityBytes = alignTo256(Math.max(1, objectCount) * 48);
    const requiredLodBytes = alignTo256(Math.max(1, objectCount) * 32);
    const requiredVisibleBytes = alignTo256(Math.max(1, objectCount) * 32);

    if (!this.visibilityBuffer || this.visibilityCapacity < requiredVisibilityBytes) {
      this.visibilityBuffer?.destroy();
      this.visibilityCapacity = requiredVisibilityBytes;
      this.visibilityBuffer = createStorageBuffer(
        this.device,
        "gpu-visibility-buffer",
        this.visibilityCapacity,
        GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST,
      );
      this.bindGroupCache.clear();
    }

    if (!this.lodBuffer || this.lodCapacity < requiredLodBytes) {
      this.lodBuffer?.destroy();
      this.lodCapacity = requiredLodBytes;
      this.lodBuffer = createStorageBuffer(
        this.device,
        "gpu-lod-buffer",
        this.lodCapacity,
        GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST,
      );
      this.bindGroupCache.clear();
    }

    if (!this.visibleBuffer || this.visibleCapacity < requiredVisibleBytes) {
      this.visibleBuffer?.destroy();
      this.visibleCapacity = requiredVisibleBytes;
      this.visibleBuffer = createStorageBuffer(
        this.device,
        "gpu-visible-buffer",
        this.visibleCapacity,
        GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST,
      );
      this.bindGroupCache.clear();
    }
  }

  private buildCameraUniform(width: number, height: number) {
    const cameraState = createCameraFrameState(this.options.viewer, width, height);
    const data = new Float32Array(28);
    data.set(cameraState.viewProjection, 0);
    data[16] = cameraState.cameraPosition[0];
    data[17] = cameraState.cameraPosition[1];
    data[18] = cameraState.cameraPosition[2];
    data[19] = strategyId(this.bufferManager?.getStrategy() ?? "queue-write");
    data[20] = width;
    data[21] = height;
    data[22] = this.instanceManager.getObjectCount();
    data[23] = this.debugOptions.showBoundingBoxes ? 1 : 0;
    data[24] = 48;
    data[25] = 22;
    data[26] = this.debugOptions.rules.minImportance;
    data[27] = this.debugOptions.rules.typeMask;
    return data;
  }

  private createCullingBindGroup(objectBuffer: GPUBuffer, visibilityBuffer: GPUBuffer, counterBuffer: GPUBuffer, cameraBuffer: GPUBuffer) {
    return this.bindGroupCache.getOrCreate(this.device!, {
      key: this.bindGroupCache.buildKey(["culling", this.cullingSystem!.bindGroupLayout, objectBuffer, visibilityBuffer, counterBuffer, cameraBuffer]),
      label: "gpu-culling-bind-group",
      layout: this.cullingSystem!.bindGroupLayout,
      entries: [
        { binding: 0, resource: { buffer: objectBuffer } },
        { binding: 1, resource: { buffer: visibilityBuffer } },
        { binding: 2, resource: { buffer: counterBuffer } },
        { binding: 3, resource: { buffer: cameraBuffer } },
      ],
    });
  }

  private createLodBindGroup(visibilityBuffer: GPUBuffer, lodBuffer: GPUBuffer, cameraBuffer: GPUBuffer) {
    return this.bindGroupCache.getOrCreate(this.device!, {
      key: this.bindGroupCache.buildKey(["lod", this.lodSelector!.bindGroupLayout, visibilityBuffer, lodBuffer, cameraBuffer]),
      label: "gpu-lod-bind-group",
      layout: this.lodSelector!.bindGroupLayout,
      entries: [
        { binding: 0, resource: { buffer: visibilityBuffer } },
        { binding: 1, resource: { buffer: lodBuffer } },
        { binding: 2, resource: { buffer: cameraBuffer } },
      ],
    });
  }

  private createCompactionBindGroup(visibilityBuffer: GPUBuffer, lodBuffer: GPUBuffer, visibleBuffer: GPUBuffer, counterBuffer: GPUBuffer, cameraBuffer: GPUBuffer) {
    return this.bindGroupCache.getOrCreate(this.device!, {
      key: this.bindGroupCache.buildKey(["compaction", this.compactionPass!.bindGroupLayout, visibilityBuffer, lodBuffer, visibleBuffer, counterBuffer, cameraBuffer]),
      label: "gpu-compaction-bind-group",
      layout: this.compactionPass!.bindGroupLayout,
      entries: [
        { binding: 0, resource: { buffer: visibilityBuffer } },
        { binding: 1, resource: { buffer: lodBuffer } },
        { binding: 2, resource: { buffer: visibleBuffer } },
        { binding: 3, resource: { buffer: counterBuffer } },
        { binding: 4, resource: { buffer: cameraBuffer } },
      ],
    });
  }

  private createSchedulerBindGroup(counterBuffer: GPUBuffer, indirectBuffer: GPUBuffer) {
    return this.bindGroupCache.getOrCreate(this.device!, {
      key: this.bindGroupCache.buildKey(["scheduler", this.scheduler!.bindGroupLayout, counterBuffer, indirectBuffer]),
      label: "gpu-scheduler-bind-group",
      layout: this.scheduler!.bindGroupLayout,
      entries: [
        { binding: 0, resource: { buffer: counterBuffer } },
        { binding: 1, resource: { buffer: indirectBuffer } },
      ],
    });
  }

  private createRenderBindGroup(visibleBuffer: GPUBuffer, cameraBuffer: GPUBuffer) {
    return this.bindGroupCache.getOrCreate(this.device!, {
      key: this.bindGroupCache.buildKey(["render", this.renderBindGroupLayout!, visibleBuffer, cameraBuffer]),
      label: "gpu-render-bind-group",
      layout: this.renderBindGroupLayout!,
      entries: [
        { binding: 0, resource: { buffer: visibleBuffer } },
        { binding: 1, resource: { buffer: cameraBuffer } },
      ],
    });
  }

  private estimateMemoryMb() {
    const managedBytes = this.bufferManager?.getAllocatedBytes() ?? 0;
    const externalBytes =
      this.visibilityCapacity +
      this.lodCapacity +
      this.visibleCapacity +
      32 +
      16 +
      32;

    return (managedBytes + externalBytes) / (1024 * 1024);
  }

  private async renderFrame() {
    if (
      !this.device ||
      !this.bufferManager ||
      !this.objectBufferHandle ||
      !this.cameraBufferHandle ||
      !this.visibilityBuffer ||
      !this.lodBuffer ||
      !this.visibleBuffer ||
      !this.counterBuffer ||
      !this.indirectBuffer
    ) {
      return;
    }

    const { width, height } = clampViewport(this.options.canvas);
    if (width !== this.currentWidth || height !== this.currentHeight) {
      this.currentWidth = width;
      this.currentHeight = height;
      this.configureContext();
    }

    const objectCount = this.instanceManager.getObjectCount();
    this.ensureStorageCapacity(objectCount);
    this.profiler.beginFrame(this.bufferManager.getStrategy(), this.bufferManager.getRingDepth());
    this.frameGraph.beginFrame();

    const frameStart = performance.now();
    const encoder = this.device.createCommandEncoder({ label: "gpu-render-encoder" });
    const uploadPlan = this.instanceManager.consumeUploadPlan();

    if (uploadPlan.changed) {
      this.bufferManager.update(this.objectBufferHandle, uploadPlan.data as unknown as BufferSource, encoder, uploadPlan.dirtyRange);
    }

    const cameraUniform = this.buildCameraUniform(width, height);
    const cameraBuffer = this.bufferManager.update(this.cameraBufferHandle, cameraUniform as unknown as BufferSource, encoder);
    const objectBuffer = this.bufferManager.currentBuffer(this.objectBufferHandle);

    this.device.queue.writeBuffer(this.counterBuffer, 0, new Uint32Array(8));
    this.device.queue.writeBuffer(this.indirectBuffer, 0, new Uint32Array([6, 0, 0, 0]));

    const cullingBindGroup = this.createCullingBindGroup(objectBuffer, this.visibilityBuffer, this.counterBuffer, cameraBuffer);
    const lodBindGroup = this.createLodBindGroup(this.visibilityBuffer, this.lodBuffer, cameraBuffer);
    const compactionBindGroup = this.createCompactionBindGroup(
      this.visibilityBuffer,
      this.lodBuffer,
      this.visibleBuffer,
      this.counterBuffer,
      cameraBuffer,
    );
    const schedulerBindGroup = this.createSchedulerBindGroup(this.counterBuffer, this.indirectBuffer);
    const renderBindGroup = this.createRenderBindGroup(this.visibleBuffer, cameraBuffer);

    this.frameGraph.runPass("compute", () => {
      const computePass = encoder.beginComputePass({ label: "gpu-compute-pass" });
      this.cullingSystem!.dispatch(computePass, cullingBindGroup, objectCount);
      this.lodSelector!.dispatch(computePass, lodBindGroup, objectCount);
      this.compactionPass!.dispatch(computePass, compactionBindGroup, objectCount);
      this.scheduler!.dispatch(computePass, schedulerBindGroup);
      computePass.end();
    });

    this.frameGraph.runPass("render", () => {
      const renderPass = encoder.beginRenderPass({
        label: "gpu-render-pass",
        colorAttachments: [
          {
            view: this.context!.getCurrentTexture().createView(),
            clearValue: { r: 0, g: 0, b: 0, a: 0 },
            loadOp: "clear",
            storeOp: "store",
          },
        ],
      });
      renderPass.setPipeline(this.renderPipeline!);
      renderPass.setBindGroup(0, renderBindGroup);
      renderPass.drawIndirect(this.indirectBuffer!, 0);
      renderPass.end();
    });

    let shouldReadBack = false;
    const now = performance.now();
    if (!this.readbackPending && now - this.lastReadbackRequest > 220) {
      shouldReadBack = true;
      this.lastReadbackRequest = now;
      this.frameGraph.runPass("readback-copy", () => {
        encoder.copyBufferToBuffer(this.counterBuffer!, 0, this.counterReadback!, 0, 32);
      });
    }

    this.device.queue.submit([encoder.finish()]);
    this.bufferManager.cleanupTransientBuffers();

    if (shouldReadBack) {
      this.readbackPending = true;
      void this.resolveReadback();
    }

    const frameEnd = performance.now();
    const frameTimeMs = now - this.lastFrameTime;
    this.lastFrameTime = now;
    const fps = frameTimeMs > 0 ? 1000 / frameTimeMs : 0;
    const profilerSnapshot = this.profiler.snapshot();
    const cpuScheduleTimeMs = frameEnd - frameStart;
    const gpuTimeMs = Math.max(0.25, frameTimeMs - cpuScheduleTimeMs * 0.55);
    const memoryMb = this.estimateMemoryMb();
    const batchMetrics = this.meshBatcher.buildFrameMetrics(
      this.instanceManager.getObjects(),
      this.debugOptions.rules,
      this.lastVisibleCount,
    );

    if (this.debugOptions.emitConsoleLogs && now - this.lastConsoleLogAt > 2000) {
      this.lastConsoleLogAt = now;
      console.info(
        `[RendererCore:${this.options.viewId}] fps=${fps.toFixed(1)} visible=${this.lastVisibleCount} hiddenRules=${this.lastHiddenByRulesCount} strategy=${profilerSnapshot.bufferStrategy} cpuSchedule=${cpuScheduleTimeMs.toFixed(2)}ms`,
      );
    }

    if (now - this.lastStatsCommit > 150) {
      this.lastStatsCommit = now;
      this.options.onStats(this.options.viewId, {
        fps: Number(fps.toFixed(1)),
        visibleCount: this.lastVisibleCount,
        culledCount: Math.max(0, objectCount - this.lastVisibleCount - this.lastHiddenByRulesCount),
        objectCount,
        drawCalls: this.lastVisibleCount > 0 ? 1 : 0,
        cpuScheduleTimeMs: Number(cpuScheduleTimeMs.toFixed(2)),
        cpuTimeMs: Number(cpuScheduleTimeMs.toFixed(2)),
        gpuTimeMs: Number(gpuTimeMs.toFixed(2)),
        frameTimeMs: Number(frameTimeMs.toFixed(2)),
        memoryMb: Number(memoryMb.toFixed(2)),
        hiddenByRulesCount: this.lastHiddenByRulesCount,
        hiddenByTypeCount: this.lastHiddenByTypeCount,
        hiddenByImportanceCount: this.lastHiddenByImportanceCount,
        compactionCount: this.lastCompactionInputCount,
        compactionRatio: objectCount > 0 ? Number(((this.lastVisibleCount / objectCount) * 100).toFixed(1)) : 0,
        bufferUpdateBytes: profilerSnapshot.bufferUpdateBytes,
        bufferUpdateCount: profilerSnapshot.bufferUpdateCount,
        dirtyRangeBytes: profilerSnapshot.dirtyRangeBytes,
        dirtyRangeCount: profilerSnapshot.dirtyRangeCount,
        fullUploadCount: profilerSnapshot.fullUploadCount,
        partialUploadCount: profilerSnapshot.partialUploadCount,
        lod0Count: this.lastLod0Count,
        lod1Count: this.lastLod1Count,
        lod2Count: this.lastLod2Count,
        batchCount: batchMetrics.batchCount,
        materialBucketCount: batchMetrics.materialBucketCount,
        geometryBucketCount: batchMetrics.geometryBucketCount,
        stateChanges: batchMetrics.stateChanges,
        ringBufferDepth: profilerSnapshot.ringBufferDepth,
        visibleListCapacity: Math.max(1, Math.floor(this.visibleCapacity / 32)),
        frameGraphPassCount: this.frameGraph.getPassCount(),
        pipelineCacheSize: this.pipelineCache.size(),
        bindGroupCacheSize: this.bindGroupCache.size(),
        bufferStrategy: profilerSnapshot.bufferStrategy,
      });
    }
  }

  private async resolveReadback() {
    if (!this.counterReadback) {
      this.readbackPending = false;
      return;
    }

    let mapped = false;
    try {
      await this.counterReadback.mapAsync(GPUMapMode.READ);
      mapped = true;
      const range = this.counterReadback.getMappedRange();
      const copy = range.slice(0);
      const values = new Uint32Array(copy);
      this.lastVisibleCount = values[0] ?? 0;
      this.lastLod0Count = values[1] ?? 0;
      this.lastLod1Count = values[2] ?? 0;
      this.lastLod2Count = values[3] ?? 0;
      this.lastHiddenByRulesCount = values[4] ?? 0;
      this.lastHiddenByTypeCount = values[5] ?? 0;
      this.lastHiddenByImportanceCount = values[6] ?? 0;
      this.lastCompactionInputCount = values[7] ?? 0;
    } catch (error) {
      if (!this.destroyed) {
        console.error(error);
      }
    } finally {
      if (mapped) {
        this.counterReadback.unmap();
      }
      this.readbackPending = false;
    }
  }
}

