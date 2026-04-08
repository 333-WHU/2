export interface FrameGraphPassRecord {
  name: string;
  durationMs: number;
}


export class FrameGraphLite {
  private passes: FrameGraphPassRecord[] = [];

  beginFrame() {
    this.passes = [];
  }

  runPass(name: string, fn: () => void) {
    const start = performance.now();
    fn();
    this.passes.push({
      name,
      durationMs: performance.now() - start,
    });
  }

  getPassCount() {
    return this.passes.length;
  }

  snapshot() {
    return this.passes.slice();
  }
}
