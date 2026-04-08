import { WorkbenchLayout } from "../components/layout/WorkbenchLayout";


export function ComparePage() {
  return (
    <WorkbenchLayout
      mode="compare"
      title="对比实验工作台"
      subtitle="Cesium 作为统一地理宿主，左侧运行 WebGL 基线路径，右侧运行 WebGPU 优化路径，用于展示剔除、LOD、压缩与调度差异。"
    />
  );
}
