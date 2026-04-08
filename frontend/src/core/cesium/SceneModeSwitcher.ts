import type { Mode, RendererProfile, RendererViewId } from "../../app/types";


interface SceneModeConfig {
  compare: boolean;
  title: string;
  subtitle: string;
  rendererViews: RendererProfile[];
  primaryViewId?: RendererViewId;
}


const sceneModeConfig: Record<Mode, SceneModeConfig> = {
  compare: {
    compare: true,
    title: "对比模式",
    subtitle: "左右并排复用同一套 Cesium 地理场景，左侧运行 WebGL 基线链路，右侧运行 WebGPU 优化链路。",
    rendererViews: [
      {
        id: "compare-left",
        runtime: "webgl",
        title: "WebGL 基线",
        subtitle: "CPU 视锥体剔除、CPU LOD 选择与常规 WebGL2 绘制。",
        debugOverlay: false,
      },
      {
        id: "compare-right",
        runtime: "webgpu",
        title: "WebGPU 优化链路",
        subtitle: "使用 WGSL 计算通道完成剔除、LOD、压缩与间接调度。",
        debugOverlay: true,
      },
    ],
  },
  webgpu: {
    compare: false,
    title: "WebGPU 模式",
    subtitle: "单场景大视口展示原生 WebGPU 优化路径，并保留调试遥测信息。",
    primaryViewId: "webgpu-main",
    rendererViews: [
      {
        id: "webgpu-main",
        runtime: "webgpu",
        title: "WebGPU 场景宿主",
        subtitle: "Cesium 负责地理底座，自研 WebGPU 覆盖层负责剔除、LOD 与调度实验。",
        debugOverlay: true,
      },
    ],
  },
  webgl: {
    compare: false,
    title: "WebGL 模式",
    subtitle: "单场景展示 CPU 基线路径，用于对照 WebGPU 优化收益。",
    primaryViewId: "webgl-main",
    rendererViews: [
      {
        id: "webgl-main",
        runtime: "webgl",
        title: "WebGL 基线宿主",
        subtitle: "Cesium 地球底座叠加 WebGL2 覆盖层，执行 CPU 剔除与 CPU LOD。",
        debugOverlay: false,
      },
    ],
  },
};


export function getSceneModeConfig(mode: Mode) {
  return sceneModeConfig[mode];
}


export function getPrimaryRendererViewId(mode: Exclude<Mode, "compare">) {
  return sceneModeConfig[mode].primaryViewId as RendererViewId;
}
