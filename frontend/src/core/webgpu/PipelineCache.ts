export class PipelineCache {
  private readonly computePipelines = new Map<string, GPUComputePipeline>();
  private readonly renderPipelines = new Map<string, GPURenderPipeline>();

  getComputePipeline(key: string, factory: () => GPUComputePipeline) {
    const cached = this.computePipelines.get(key);
    if (cached) {
      return cached;
    }

    const pipeline = factory();
    this.computePipelines.set(key, pipeline);
    return pipeline;
  }

  getRenderPipeline(key: string, factory: () => GPURenderPipeline) {
    const cached = this.renderPipelines.get(key);
    if (cached) {
      return cached;
    }

    const pipeline = factory();
    this.renderPipelines.set(key, pipeline);
    return pipeline;
  }

  size() {
    return this.computePipelines.size + this.renderPipelines.size;
  }

  clear() {
    this.computePipelines.clear();
    this.renderPipelines.clear();
  }
}
