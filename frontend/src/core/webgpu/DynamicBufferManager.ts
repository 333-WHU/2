import type { BufferStrategy } from "../../app/types";
import { BufferUpdateProfiler, type BufferWriteRange } from "./BufferUpdateProfiler";


export interface ManagedBufferHandle {
  label: string;
  size: number;
  usage: GPUBufferUsageFlags;
  buffers: GPUBuffer[];
  activeIndex: number;
}


function alignTo256(value: number) {
  return Math.max(256, Math.ceil(value / 256) * 256);
}


function toUint8View(data: BufferSource) {
  if (data instanceof ArrayBuffer) {
    return new Uint8Array(data);
  }

  return new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
}


function requiredRingDepth(strategy: BufferStrategy) {
  switch (strategy) {
    case "double-buffer":
      return 2;
    case "triple-buffer":
      return 3;
    case "ring-buffer":
      return 4;
    default:
      return 1;
  }
}


export class DynamicBufferManager {
  private strategy: BufferStrategy;
  private readonly buffers = new Set<ManagedBufferHandle>();
  private readonly transientBuffers = new Map<GPUBuffer, number>();

  constructor(
    private readonly device: GPUDevice,
    private readonly profiler: BufferUpdateProfiler,
    strategy: BufferStrategy,
  ) {
    this.strategy = strategy;
  }

  setStrategy(strategy: BufferStrategy) {
    this.strategy = strategy;
  }

  getStrategy() {
    return this.strategy;
  }

  getRingDepth() {
    return requiredRingDepth(this.strategy);
  }

  createManagedBuffer(label: string, size: number, usage: GPUBufferUsageFlags) {
    const managed: ManagedBufferHandle = {
      label,
      size: alignTo256(size),
      usage,
      buffers: [],
      activeIndex: 0,
    };

    this.ensureBufferCount(managed, requiredRingDepth(this.strategy));
    this.buffers.add(managed);
    return managed;
  }

  currentBuffer(managed: ManagedBufferHandle) {
    return managed.buffers[managed.activeIndex];
  }

  update(
    managed: ManagedBufferHandle,
    data: BufferSource,
    encoder?: GPUCommandEncoder,
    dirtyRange?: BufferWriteRange,
  ) {
    const bytes = toUint8View(data);
    const byteLength = bytes.byteLength;
    const requiredSize = alignTo256(Math.max(1, byteLength));
    const bufferCount = requiredRingDepth(this.strategy);
    const range = dirtyRange ?? { offset: 0, size: byteLength };
    const writeBytes = bytes.subarray(range.offset, range.offset + range.size);

    if (requiredSize > managed.size) {
      this.destroyManagedBuffers(managed);
      managed.size = requiredSize;
      this.ensureBufferCount(managed, bufferCount);
    } else if (managed.buffers.length !== bufferCount) {
      this.destroyManagedBuffers(managed);
      this.ensureBufferCount(managed, bufferCount);
    }

    if (bufferCount > 1) {
      managed.activeIndex = (managed.activeIndex + 1) % managed.buffers.length;
    } else {
      managed.activeIndex = 0;
    }

    const target = managed.buffers[managed.activeIndex];
    if (range.size <= 0) {
      return target;
    }

    const isFullUpload = range.offset === 0 && range.size === byteLength;

    if (this.strategy === "staging-copy") {
      if (!encoder) {
        throw new Error("staging-copy strategy requires a command encoder.");
      }

      const staging = this.device.createBuffer({
        label: `${managed.label}-staging`,
        size: alignTo256(range.size),
        usage: GPUBufferUsage.COPY_SRC,
        mappedAtCreation: true,
      });

      const mappedRange = staging.getMappedRange();
      new Uint8Array(mappedRange, 0, range.size).set(writeBytes);
      staging.unmap();
      encoder.copyBufferToBuffer(staging, 0, target, range.offset, range.size);
      this.transientBuffers.set(staging, range.size);
      this.profiler.recordUpdate(byteLength, range, isFullUpload);
      return target;
    }

    this.device.queue.writeBuffer(target, range.offset, writeBytes);
    this.profiler.recordUpdate(byteLength, range, isFullUpload);
    return target;
  }

  cleanupTransientBuffers() {
    this.transientBuffers.forEach((_, buffer) => buffer.destroy());
    this.transientBuffers.clear();
  }

  getAllocatedBytes() {
    let total = 0;
    this.buffers.forEach((managed) => {
      total += managed.size * managed.buffers.length;
    });
    this.transientBuffers.forEach((size) => {
      total += size;
    });
    return total;
  }

  destroy() {
    this.buffers.forEach((managed) => this.destroyManagedBuffers(managed));
    this.buffers.clear();
    this.cleanupTransientBuffers();
  }

  private ensureBufferCount(managed: ManagedBufferHandle, count: number) {
    while (managed.buffers.length < count) {
      managed.buffers.push(
        this.device.createBuffer({
          label: `${managed.label}-${managed.buffers.length}`,
          size: managed.size,
          usage: managed.usage,
        }),
      );
    }
  }

  private destroyManagedBuffers(managed: ManagedBufferHandle) {
    managed.buffers.forEach((buffer) => buffer.destroy());
    managed.buffers = [];
    managed.activeIndex = 0;
  }
}
