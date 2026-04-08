/// <reference types="vite/client" />

declare const CESIUM_BASE_URL: string;

interface ImportMetaEnv {
  readonly VITE_API_BASE_URL?: string;
  readonly VITE_CESIUM_ION_TOKEN?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}

declare global {
  type GPUBufferUsageFlags = number;
  type GPUTextureFormat = string;
  type GPUBuffer = any;
  type GPUDevice = any;
  type GPUAdapter = any;
  type GPUCommandEncoder = any;
  type GPUComputePipeline = any;
  type GPURenderPipeline = any;
  type GPUBindGroupLayout = any;
  type GPUBindGroup = any;
  type GPUComputePassEncoder = any;
  type GPUCanvasContext = any;

  const GPUBufferUsage: {
    STORAGE: number;
    COPY_DST: number;
    COPY_SRC: number;
    UNIFORM: number;
    INDIRECT: number;
    MAP_READ: number;
  };

  const GPUShaderStage: {
    COMPUTE: number;
    VERTEX: number;
    FRAGMENT: number;
  };

  const GPUMapMode: {
    READ: number;
  };

  interface Window {
    CESIUM_BASE_URL: string;
  }

  interface Navigator {
    gpu?: {
      getPreferredCanvasFormat?: () => GPUTextureFormat;
      requestAdapter?: () => Promise<GPUAdapter | null>;
    };
  }
}

export {};
