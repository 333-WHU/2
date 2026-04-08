# 缓冲区更新策略说明

## 1. 设计背景

在渲染系统中，CPU 每帧都需要把对象数据、实例数据、相机参数等内容写入 GPU 缓冲区。

如果更新方式设计不合理，会产生：

- 频繁 CPU-GPU 同步
- 缓冲区争用
- 重复上传过多无变化数据
- 帧时间抖动

因此，本项目将缓冲区更新策略单独作为一个实验维度进行展示。

## 2. 项目中的策略类型

前端当前支持以下策略：

- `queue-write`
- `staging-copy`
- `double-buffer`
- `triple-buffer`
- `ring-buffer`

这些策略由 `DynamicBufferManager` 管理，并通过性能面板输出统计信息。

## 3. 各策略含义

### 3.1 `queue-write`

最直接的方式：

- CPU 直接调用 `queue.writeBuffer`
- 实现简单
- 适合小规模数据或 MVP 阶段

缺点：

- 更新频繁时容易形成瓶颈
- 不利于解释更高级的缓冲策略

### 3.2 `staging-copy`

思路：

- 先把数据写入 staging buffer
- 再通过 copy 命令拷贝到目标缓冲区

优点：

- 结构更清晰
- 更接近正式图形管线的资源更新方式

### 3.3 `double-buffer`

思路：

- 维护两份缓冲区
- 当前帧写一份，另一份供 GPU 使用
- 下一帧交换角色

优点：

- 减少读写冲突
- 比单缓冲更稳定

### 3.4 `triple-buffer`

思路：

- 在双缓冲基础上再增加一份缓冲区
- 让 CPU 与 GPU 的解耦更充分

优点：

- 更适合高帧率或波动较大的场景
- 降低等待概率

代价：

- 显存占用更高
- 管理逻辑更复杂

### 3.5 `ring-buffer`

思路：

- 把一个大缓冲区视为环形区域
- 每帧占用其中一段
- 通过偏移和范围管理复用空间

优点：

- 空间复用效率较高
- 很适合实例数据等连续流式更新

## 4. dirty range 更新

### 4.1 为什么要有 dirty range

若每帧都整块上传，会把大量未变化数据重复写入 GPU。

因此引入 `dirty range`：

- 只记录发生变化的区间
- 只上传发生变化的数据范围

### 4.2 项目中的意义

这类指标非常适合展示：

- `bufferUpdateBytes`
- `dirtyRangeBytes`
- `dirtyRangeCount`
- `fullUploadCount`
- `partialUploadCount`

这些统计可以直观说明：

- 当前策略是否节省了带宽
- 更新是否足够细粒度
- 系统是否避免了整块重传

## 5. triple buffer / ring buffer 为什么适合论文展示

因为它们不仅是“能跑”，而且是“可解释”的优化点：

- 三缓冲强调减少 CPU-GPU 冲突
- 环形缓冲强调流式分配与空间复用
- dirty range 强调细粒度更新

这些内容在答辩时比单纯展示 FPS 更容易体现工程深度。

## 6. 性能面板中应如何理解这些指标

### `bufferUpdateBytes`

本帧总上传字节量。

### `dirtyRangeBytes`

本帧仅脏区上传的字节量。

### `dirtyRangeCount`

本帧脏区段数。

### `fullUploadCount`

整块上传次数。

### `partialUploadCount`

局部上传次数。

### `ringBufferDepth`

环形或多缓冲策略中的深度信息。

## 7. 结论

本项目把缓冲区更新策略从“底层实现细节”提升为“可观测、可比较、可讲解的实验维度”。

这对于毕业设计尤其重要，因为它能证明：

- 项目不仅比较了 WebGL 和 WebGPU
- 还进一步比较了 GPU 时代常见的数据更新组织方式
- 并通过 profiler 面板把这些差异显式展示出来