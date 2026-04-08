import { WorkbenchLayout } from "../components/layout/WorkbenchLayout";


export function WebGPUPage() {
  return (
    <WorkbenchLayout
      mode="webgpu"
      title="WebGPU 优化工作台"
      subtitle="突出展示原生 WebGPU 链路，包括 GPU 视锥体剔除、LOD 选择、可见列表压缩、间接调度与动态缓冲策略。"
    />
  );
}
