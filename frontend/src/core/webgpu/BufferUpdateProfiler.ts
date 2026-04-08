import type { BufferStrategy } from "../../app/types";


export interface BufferWriteRange {
  offset: number;
  size: number;
}


export class BufferUpdateProfiler {
  private bytes = 0;
  private count = 0;
  private dirtyRangeBytes = 0;
  private dirtyRangeCount = 0;
  private fullUploadCount = 0;
  private partialUploadCount = 0;
  private strategy: BufferStrategy = "queue-write";
  private ringDepth = 1;

  beginFrame(strategy: BufferStrategy, ringDepth: number) {
    this.bytes = 0;
    this.count = 0;
    this.dirtyRangeBytes = 0;
    this.dirtyRangeCount = 0;
    this.fullUploadCount = 0;
    this.partialUploadCount = 0;
    this.strategy = strategy;
    this.ringDepth = ringDepth;
  }

  recordUpdate(byteLength: number, range: BufferWriteRange, isFullUpload: boolean) {
    this.bytes += byteLength;
    this.count += 1;
    this.dirtyRangeBytes += range.size;
    this.dirtyRangeCount += 1;

    if (isFullUpload) {
      this.fullUploadCount += 1;
    } else {
      this.partialUploadCount += 1;
    }
  }

  snapshot() {
    return {
      bufferUpdateBytes: this.bytes,
      bufferUpdateCount: this.count,
      dirtyRangeBytes: this.dirtyRangeBytes,
      dirtyRangeCount: this.dirtyRangeCount,
      fullUploadCount: this.fullUploadCount,
      partialUploadCount: this.partialUploadCount,
      ringBufferDepth: this.ringDepth,
      bufferStrategy: this.strategy,
    };
  }
}
