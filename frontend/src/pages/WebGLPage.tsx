import { WorkbenchLayout } from "../components/layout/WorkbenchLayout";


export function WebGLPage() {
  return (
    <WorkbenchLayout
      mode="webgl"
      title="WebGL 基线工作台"
      subtitle="保留 Cesium 地理底座，覆盖层执行 CPU 侧视锥体剔除、CPU 侧 LOD 选择与常规 WebGL2 绘制，用于和 WebGPU 结果对照。"
    />
  );
}
