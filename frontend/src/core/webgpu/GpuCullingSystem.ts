import cullingShaderSource from "./shaders/culling.wgsl?raw";
import type { PipelineCache } from "./PipelineCache";


export class GpuCullingSystem {
  readonly pipeline: GPUComputePipeline;
  readonly bindGroupLayout: GPUBindGroupLayout;

  constructor(device: GPUDevice, pipelineCache?: PipelineCache) {
    this.bindGroupLayout = device.createBindGroupLayout({
      label: "gpu-culling-bind-group-layout",
      entries: [
        { binding: 0, visibility: GPUShaderStage.COMPUTE, buffer: { type: "read-only-storage" } },
        { binding: 1, visibility: GPUShaderStage.COMPUTE, buffer: { type: "storage" } },
        { binding: 2, visibility: GPUShaderStage.COMPUTE, buffer: { type: "storage" } },
        { binding: 3, visibility: GPUShaderStage.COMPUTE, buffer: { type: "uniform" } },
      ],
    });

    this.pipeline = pipelineCache?.getComputePipeline("gpu-culling-pipeline", () =>
      device.createComputePipeline({
        label: "gpu-culling-pipeline",
        layout: device.createPipelineLayout({ bindGroupLayouts: [this.bindGroupLayout] }),
        compute: {
          module: device.createShaderModule({ code: cullingShaderSource }),
          entryPoint: "main",
        },
      }),
    ) ?? device.createComputePipeline({
      label: "gpu-culling-pipeline",
      layout: device.createPipelineLayout({ bindGroupLayouts: [this.bindGroupLayout] }),
      compute: {
        module: device.createShaderModule({ code: cullingShaderSource }),
        entryPoint: "main",
      },
    });
  }

  dispatch(passEncoder: GPUComputePassEncoder, bindGroup: GPUBindGroup, objectCount: number) {
    passEncoder.setPipeline(this.pipeline);
    passEncoder.setBindGroup(0, bindGroup);
    passEncoder.dispatchWorkgroups(Math.max(1, Math.ceil(objectCount / 64)));
  }
}
