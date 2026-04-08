# WebGPU 渲染管线说明

## 1. 目标

本项目中的 WebGPU 管线并不是完整商用渲染器，而是一条用于实验、展示和论文说明的增强型覆盖层渲染路径。

它的目标是把以下优化点放到一条可解释的 GPU 链路中：

- 视锥体剔除
- 业务规则筛选
- LOD 选择
- 可见列表压缩
- 批处理与缓存复用
- 动态缓冲区更新

## 2. 管线位置

在整个系统中，WebGPU 管线工作在 Cesium 宿主之上：

```text
Cesium 负责真实地理场景宿主
-> WebGPU 覆盖层读取当前实验对象集
-> 计算阶段完成剔除/LOD/压缩
-> 渲染阶段绘制覆盖层代理对象
```

因此，WebGPU 模块不是直接替代 Cesium，而是承担“优化实验层”的职责。

## 3. 关键模块

主要代码位于：

- `frontend/src/core/webgpu/RendererCore.ts`
- `frontend/src/core/webgpu/GpuCullingSystem.ts`
- `frontend/src/core/webgpu/GpuLodSelector.ts`
- `frontend/src/core/webgpu/VisibilityCompactionPass.ts`
- `frontend/src/core/webgpu/PipelineCache.ts`
- `frontend/src/core/webgpu/BindGroupCache.ts`
- `frontend/src/core/webgpu/MeshBatcher.ts`
- `frontend/src/core/webgpu/InstanceManager.ts`
- `frontend/src/core/webgpu/FrameGraphLite.ts`
- `frontend/src/core/webgpu/DynamicBufferManager.ts`

## 4. 执行流程

每帧可以抽象成以下步骤：

### 4.1 CPU 侧准备

CPU 负责：

- 从前端状态中取得当前可见资产集合
- 生成实验对象集
- 更新摄像机参数和规则参数
- 组织本帧调度所需缓冲区

### 4.2 GPU 剔除阶段

`GpuCullingSystem` 读取对象缓冲和相机缓冲，完成：

- 基础视锥体剔除
- 距离和屏幕误差计算
- 写入可见性中间结果
- 统计规则过滤与剔除数量

### 4.3 GPU LOD 阶段

`GpuLodSelector` 在可见性结果基础上：

- 读取距离与屏幕误差
- 结合重要性等级做 LOD 判定
- 生成每个实例的 LOD 输出
- 记录 LOD 0 / 1 / 2 分布

### 4.4 Compaction 阶段

`VisibilityCompactionPass` 会把稀疏的可见结果压缩为连续可见列表：

- 过滤不可见实例
- 把可见实例写入紧凑缓冲区
- 更新计数器
- 形成后续绘制可直接消费的实例列表

### 4.5 调度与绘制阶段

`RendererCore` 结合：

- `MeshBatcher`
- `InstanceManager`
- `PipelineCache`
- `BindGroupCache`

尽量减少：

- pipeline 重建
- bind group 重建
- 材质切换
- 几何切换
- 每帧重复上传

## 5. 缓存与批处理策略

### `PipelineCache`

作用：

- 按 shader、格式、拓扑、状态组合缓存渲染管线
- 减少每帧反复创建 pipeline 的开销

### `BindGroupCache`

作用：

- 对同一组 buffer / layout 复用 bind group
- 降低资源绑定的重复创建成本

### `MeshBatcher`

作用：

- 按材质和几何分桶
- 把同类对象尽量合并到更少批次
- 降低 draw call 和状态切换次数

### `InstanceManager`

作用：

- 管理实例级数据布局
- 组织实例偏移、实例属性和批次映射

### `FrameGraphLite`

作用：

- 用轻量方式表达每帧 pass 顺序
- 让剔除、LOD、compaction、渲染阶段关系更清晰
- 便于论文中解释执行顺序

## 6. 与 WebGL 基线的差异

WebGL 基线路径中：

- 剔除在 CPU 做
- 规则过滤在 CPU 做
- LOD 在 CPU 做
- 绘制调度也主要在 CPU 侧组织

WebGPU 增强路径中：

- 剔除放到 GPU 计算阶段
- 规则筛选合并进 GPU 链路
- LOD 放到 GPU 计算阶段
- 可见列表通过 compaction 压缩
- 渲染阶段更多依赖紧凑列表与缓存系统

## 7. 论文表达建议

在论文或答辩中，可以把 WebGPU 管线概括为：

“系统在 Cesium 宿主场景之上构建了一条原生 WebGPU 覆盖层渲染链路，通过计算着色器完成可见性判定、LOD 选择与可见列表压缩，并借助缓存、批处理和动态缓冲策略降低 CPU 调度和状态切换开销。”

这比单纯说“用了 WebGPU”更具有技术含量和可解释性。