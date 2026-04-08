# API 设计说明

## 1. 设计原则

后端 API 设计遵循以下原则：

- 资源语义清晰：围绕 `assets`、`scenes`、`uploads`
- 默认场景易于前端启动：避免前端初始化时写复杂拼装逻辑
- 删除行为可解释：区分“只删记录”和“记录 + 文件一起删”
- 后台和接口语义一致：页面能做的操作，接口也应可表达

## 2. 资源模型

### 资产 `Asset`

核心字段：

- `id`
- `name`
- `type`
- `file_path`
- `description`
- `importance_level`
- `enabled`
- `visible_by_default`
- 上传信息：`original_filename`、`content_type`、`file_size`
- 场景关联：`scene_ids`、`scene_names`、`scene_count`

### 场景 `Scene`

核心字段：

- `id`
- `name`
- `description`
- `is_default`
- `asset_ids`
- `asset_count`

## 3. 资产接口

### `GET /api/assets`

用途：

- 前端启动时拉取资产列表
- 后台搜索和筛选

典型查询参数：

- `q`：按名称、描述、路径搜索
- `type`：按资产类型筛选
- `enabled`：按启用状态筛选

### `GET /api/assets/{asset_id}`

用途：

- 获取资产详情
- 检查文件是否存在
- 判断该文件是否属于上传目录中的受管文件

典型返回：

- 资产元数据
- 文件存在标记
- 解析后的绝对路径信息
- 是否允许安全删除物理文件

### `POST /api/assets`

用途：

- 创建资产记录

适合：

- 通过脚本导入数据
- 后台表单创建资产

### `PATCH /api/assets/{asset_id}`

用途：

- 更新资产元数据、启用状态、默认可见状态和重要性

### `POST /api/assets/bulk-toggle`

用途：

- 批量启用或批量禁用资产

### `DELETE /api/assets/{asset_id}`

用途：

- 删除资产

删除策略：

- `delete_file=false`：仅删除数据库记录
- `delete_file=true`：删除数据库记录并尝试删除物理文件

## 4. 上传接口

### `POST /api/uploads`

用途：

- 上传资产文件

后端处理内容：

- 校验类型与扩展名匹配
- 校验文件大小限制
- 保存到 `backend/uploads/`
- 返回受管路径，例如 `/uploads/xxx.ext`

## 5. 场景接口

### `GET /api/scenes`

用途：

- 获取场景列表

### `GET /api/scenes/default`

用途：

- 获取当前默认场景

### `GET /api/scenes/{scene_id}/assets`

用途：

- 获取某个场景绑定的资产集合

### `GET /api/scenes/default/assets`

用途：

- 前端启动时快速拉取默认显示集

### `POST /api/scenes`

用途：

- 创建场景并绑定多个资产

### `PATCH /api/scenes/{scene_id}`

用途：

- 更新场景名称、描述、默认状态与绑定资产

### `DELETE /api/scenes/{scene_id}`

用途：

- 删除场景

## 6. 前端如何消费这些接口

前端启动入口在：

- `frontend/src/store/useAppStore.ts`

初始化流程：

1. 调用 `fetchAssets()` 请求 `/api/assets`
2. 调用 `fetchScenes()` 请求 `/api/scenes`
3. 调用 `fetchDefaultScene()` 请求 `/api/scenes/default`
4. 调用 `fetchDefaultSceneAssets()` 请求 `/api/scenes/default/assets`
5. 决定 `selectedSceneId` 和 `selectedAssetIds`
6. 将可见资产挂给 Cesium，将覆盖层资产传给 WebGL / WebGPU 渲染器

## 7. 推荐的数据导入流程

如果你要把真实数据导入系统，推荐如下流程：

1. 先上传文件到后端，走 `/api/uploads`
2. 再创建资产记录，走 `/api/assets`
3. 再创建场景并绑定这些资产，走 `/api/scenes`
4. 把某个场景设为默认场景
5. 前端重新加载后即可自动显示默认场景对应资产

## 8. 为什么这样设计

这套 API 不是为了追求“大而全”，而是为了让项目在展示和论文中容易解释：

- 数据从哪里来
- 谁决定默认显示哪些资源
- 前端启动时如何拿到默认显示集
- 删除时为什么可以区分删记录和删文件
- GPU / WebGL 对比为什么能复用同一套资产与场景数据

因此，这是一套偏“实验平台 / 答辩友好型”的 API 设计。