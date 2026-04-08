import schedulerShaderSource from "./shaders/scheduler.wgsl?raw";
import type { PipelineCache } from "./PipelineCache";


export class GpuScheduler {
  readonly pipeline: GPUComputePipeline;
  readonly bindGroupLayout: GPUBindGroupLayout;

  constructor(device: GPUDevice, pipelineCache?: PipelineCache) {
    this.bindGroupLayout = device.createBindGroupLayout({
      label: "gpu-scheduler-bind-group-layout",
      entries: [
        { binding: 0, visibility: GPUShaderStage.COMPUTE, buffer: { type: "storage" } },
        { binding: 1, visibility: GPUShaderStage.COMPUTE, buffer: { type: "storage" } },
      ],
    });

    this.pipeline = pipelineCache?.getComputePipeline("gpu-scheduler-pipeline", () =>
      device.createComputePipeline({
        label: "gpu-scheduler-pipeline",
        layout: device.createPipelineLayout({ bindGroupLayouts: [this.bindGroupLayout] }),
        compute: {
          module: device.createShaderModule({ code: schedulerShaderSource }),
          entryPoint: "main",
        },
      }),
    ) ?? device.createComputePipeline({
      label: "gpu-scheduler-pipeline",
      layout: device.createPipelineLayout({ bindGroupLayouts: [this.bindGroupLayout] }),
      compute: {
        module: device.createShaderModule({ code: schedulerShaderSource }),
        entryPoint: "main",
      },
    });
  }

  dispatch(passEncoder: GPUComputePassEncoder, bindGroup: GPUBindGroup) {
    passEncoder.setPipeline(this.pipeline);
    passEncoder.setBindGroup(0, bindGroup);
    passEncoder.dispatchWorkgroups(1);
  }
}
