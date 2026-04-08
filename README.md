# WebGPU 地理场景优化器

## 项目简介

这是一个面向毕业设计展示、答辩说明和论文写作的地理三维实验平台。

项目不试图重新实现完整 GIS 引擎，而是将职责明确拆分：

- `Cesium` 负责地理场景宿主、地球、相机、地形、影像、3D Tiles 和模型承载。
- `FastAPI + SQLite` 负责资产管理、场景管理、上传校验、后台页面与接口服务。
- `React + TypeScript + Zustand` 负责实验工作台、模式切换、日志面板和性能面板。
- `自研 WebGL / WebGPU 覆盖层` 负责论文重点的优化链路，包括剔除、LOD、业务规则筛选、可见列表压缩、批处理、缓存和动态缓冲管理。

## 架构图

```text
+--------------------------------------------------------------+
|                        前端实验工作台                        |
|              React + Zustand + Cesium Host                   |
|--------------------------------------------------------------|
|  对比模式  |  WebGPU 模式  |  WebGL 模式  |  日志 / 性能 / 调试 |
+-----------------------------+--------------------------------+
                              |
                              v
+--------------------------------------------------------------+
|                        Cesium 场景宿主                        |
|--------------------------------------------------------------|
| Globe | Camera | Terrain | Imagery | 3D Tiles | Models       |
+-----------------------------+--------------------------------+
                              |
                +-------------+-------------+
                |                           |
                v                           v
+------------------------------+   +---------------------------+
|       WebGL 基线路径         |   |       WebGPU 优化路径      |
|------------------------------|   |---------------------------|
| CPU 剔除                     |   | GPU 剔除                  |
| CPU 规则过滤                 |   | GPU 规则过滤              |
| CPU LOD                      |   | GPU LOD                   |
| WebGL2 绘制                  |   | Compaction + 间接调度     |
+------------------------------+   | 缓冲 / Cache / Batcher    |
                                   +---------------------------+

+--------------------------------------------------------------+
|                         后端控制平面                         |
|--------------------------------------------------------------|
| 资产 | 场景 | 上传 | 后台模板页 | SQLite                    |
+--------------------------------------------------------------+
```

## 项目结构

```text
WebGPU-Geospatial-Optimizer/
├─ backend/
│  ├─ app/
│  │  ├─ routers/
│  │  ├─ static/
│  │  ├─ templates/
│  │  ├─ crud.py
│  │  ├─ db.py
│  │  ├─ main.py
│  │  ├─ models.py
│  │  ├─ schemas.py
│  │  └─ storage.py
│  ├─ uploads/
│  └─ requirements.txt
├─ docs/
│  ├─ architecture.md
│  ├─ webgpu-pipeline.md
│  ├─ gpu-culling-lod.md
│  ├─ buffer-update-strategies.md
│  ├─ api-design.md
│  └─ phase-1-mvp.md
├─ frontend/
│  ├─ src/
│  │  ├─ api/
│  │  ├─ app/
│  │  ├─ components/
│  │  ├─ core/
│  │  ├─ pages/
│  │  └─ store/
│  ├─ package.json
│  └─ vite.config.ts
└─ package.json
```

## 环境要求

### 运行环境

- Node.js 18+
- npm 9+
- Python 3.11+

### 浏览器要求

- `WebGPU 模式` 需要浏览器支持 WebGPU
- 如果不支持 WebGPU，系统会自动回退到 WebGL 基线路径
- `Compare` 和 `WebGL` 模式仅要求 WebGL2 可用

## 安装与启动

### 1. 安装后端依赖

```bash
cd backend
pip install -r requirements.txt
cd ..
```

### 2. 安装前端依赖

```bash
npm install
cd frontend
npm install
cd ..
```

### 3. 启动前后端

在仓库根目录执行：

```bash
npm run dev
```

这会同时启动：

- 前端：`http://localhost:5173`
- 后端：`http://localhost:8000`
- 后台：`http://localhost:8000/admin/assets`

### 4. 单独启动

仅启动前端：

```bash
npm --prefix frontend run dev
```

仅启动后端：

```bash
python -m uvicorn app.main:app --reload --port 8000 --app-dir backend
```

## 后端如何导入数据并在前端显示

当前项目有三条常用导入链路。

### 方式一：启动时自动注入演示数据

后端启动时会执行：

- `backend/app/main.py` 中的 `seed_demo_data()`
- 如果数据库中没有资产，就自动写入演示资产和默认场景

适合：

- 首次启动
- 演示环境快速落地
- 保证前端不为空白

### 方式二：通过后台页面导入资产

访问后台：

- `/admin/assets`
- `/admin/assets/new`
- `/admin/scenes`

操作流程：

1. 在资产后台新建资产
2. 选择资产类型
3. 上传文件或填写文件路径
4. 设置启用状态、默认可见状态、重要性等级
5. 在场景后台创建场景并绑定多个资产
6. 可将某个场景设置为默认场景

后端会把数据写入：

- `assets` 表
- `scenes` 表
- `scene_assets` 关联表
- 上传文件会落到 `backend/uploads/`

### 方式三：直接调用接口导入

可以直接使用接口写入资产和场景。

典型接口：

- `POST /api/assets`
- `PATCH /api/assets/{asset_id}`
- `POST /api/uploads`
- `POST /api/scenes`
- `PATCH /api/scenes/{scene_id}`

如果你后续要接入批量导入脚本，建议走这一层，而不是直接写数据库。

### 前端如何拿到并显示这些数据

前端初始化发生在：

- `frontend/src/store/useAppStore.ts`
- 核心入口是 `fetchBootstrapData()`

初始化时会并行请求：

- `GET /api/assets`
- `GET /api/scenes`
- `GET /api/scenes/default`
- `GET /api/scenes/default/assets`

随后前端完成以下步骤：

1. 把资产清单写入 Zustand store
2. 把场景列表写入 Zustand store
3. 解析默认场景或当前选中场景
4. 得到 `selectedAssetIds`
5. 用 `selectVisibleAssets` 计算 Cesium 实际挂载资产
6. 用 `selectOverlayAssets` 计算 WebGL / WebGPU 覆盖层实验对象
7. `CesiumSceneHost` 驱动 Cesium 加载资产并启动覆盖层渲染器

也就是说，完整链路是：

```text
后端导入资产/场景
-> SQLite / uploads 持久化
-> /api/assets 和 /api/scenes* 提供数据
-> Zustand store 初始化 selectedAssetIds
-> CesiumSceneHost + AssetVisibilityController 挂载资源
-> WebGL/WebGPU overlay 根据资产列表构造实验对象并显示
```

## 前后端联调方式

推荐联调顺序：

1. 启动后端，确认 `http://localhost:8000/healthz` 返回 `ok`
2. 打开后台导入或编辑资产
3. 在后台创建场景并绑定资产
4. 设置默认场景
5. 启动前端，进入 `Compare` 或 `WebGPU` 页面
6. 确认左侧“场景绑定”能看到新场景
7. 切换场景，确认前端资产集合发生变化

## 三种模式说明

### 对比模式 `Compare`

- 左侧：WebGL 基线路径
- 右侧：WebGPU 优化路径
- 两侧共用同一套 Cesium 宿主场景
- 支持视角同步，适合展示对照效果

### `WebGPU` 模式

- 单视口重点展示 GPU 剔除、LOD、compaction 和缓存指标
- 适合论文截图、答辩重点展示与 profiler 讲解

### `WebGL` 模式

- 保留 CPU 剔除和 CPU LOD 的基线实现
- 适合和 WebGPU 数据做性能对比

## 哪些是原生 WebGPU 实现

原生 WebGPU 覆盖层主要包括：

- WGSL 计算着色器剔除
- WGSL LOD 选择
- 可见列表 compaction
- PipelineCache
- BindGroupCache
- MeshBatcher
- InstanceManager
- FrameGraphLite
- DynamicBufferManager
- Buffer profiler

这些模块位于：

- `frontend/src/core/webgpu/`
- `frontend/src/core/webgpu/shaders/`

## 哪些由 Cesium 承担

Cesium 负责：

- 地球与地理坐标系
- 地形、影像、3D Tiles、模型宿主
- 相机控制与飞行
- 场景底层容器
- 和后端资产路径对应的真实资源挂载

也就是说，Cesium 是宿主，不是本项目优化实验本身。

## 与 WebGL baseline 的对比点

对比重点包括：

- 剔除执行位置：CPU vs GPU
- LOD 判定位置：CPU vs GPU
- 可见列表生成方式：普通遍历 vs compaction
- 调度方式：常规 draw vs 间接调度思路
- 缓冲更新策略：简单写入 vs ring/triple/dirty-range
- 状态组织：普通路径 vs cache/batcher/bucket 化

## 当前局限

- WebGPU 路径仍是实验型架构，不是完整商业渲染器
- 真实 3D Tiles / glTF 数据接入深度仍有限
- GPU profiler 数据有一部分仍为近似统计值
- Compare 模式主要用于教学和答辩展示，不追求完全生产化
- 目前仍有前端大 bundle 警告，需要后续拆包优化

## 后续扩展方向

- 增加资产批量导入脚本和 CSV/JSON 清单导入
- 接入真实地理数据集并补充论文实验数据
- 扩展更多 WebGPU profiler 指标
- 增加自动截图和实验记录导出
- 补充更细的可视化调试开关
- 将后台从 SQLite 演进到更完整的数据管理方案