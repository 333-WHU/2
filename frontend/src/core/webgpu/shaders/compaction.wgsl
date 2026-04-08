struct VisibilityEntry {
  screen: vec4<f32>,
  stats: vec4<f32>,
  lod: vec4<f32>,
}

struct LodEntry {
  data: vec4<f32>,
  extra: vec4<f32>,
}

struct VisibleInstance {
  screen: vec4<f32>,
  meta: vec4<f32>,
}

struct CounterState {
  visibleCount: atomic<u32>,
  lod0Count: atomic<u32>,
  lod1Count: atomic<u32>,
  lod2Count: atomic<u32>,
  hiddenByRulesCount: atomic<u32>,
  hiddenByTypeCount: atomic<u32>,
  hiddenByImportanceCount: atomic<u32>,
  compactionInputCount: atomic<u32>,
}

struct CameraUniforms {
  viewProj: mat4x4<f32>,
  cameraPosition: vec4<f32>,
  viewport: vec4<f32>,
  tuning: vec4<f32>,
}

@group(0) @binding(0) var<storage, read> visibility: array<VisibilityEntry>;
@group(0) @binding(1) var<storage, read> lodData: array<LodEntry>;
@group(0) @binding(2) var<storage, read_write> visibleInstances: array<VisibleInstance>;
@group(0) @binding(3) var<storage, read_write> counters: CounterState;
@group(0) @binding(4) var<uniform> camera: CameraUniforms;

@compute @workgroup_size(64)
fn main(@builtin(global_invocation_id) global_id: vec3<u32>) {
  let index = global_id.x;
  let objectCount = u32(camera.viewport.z);
  if (index >= objectCount) {
    return;
  }

  let visibilityEntry = visibility[index];
  let lodEntry = lodData[index];
  if (visibilityEntry.screen.w < 1.5 || lodEntry.data.x < 0.0) {
    return;
  }

  let writeIndex = atomicAdd(&counters.visibleCount, 1u);
  if (lodEntry.data.x < 0.5) {
    _ = atomicAdd(&counters.lod0Count, 1u);
  } else if (lodEntry.data.x < 1.5) {
    _ = atomicAdd(&counters.lod1Count, 1u);
  } else {
    _ = atomicAdd(&counters.lod2Count, 1u);
  }

  visibleInstances[writeIndex].screen = vec4<f32>(visibilityEntry.screen.x, visibilityEntry.screen.y, lodEntry.extra.x, lodEntry.data.y);
  visibleInstances[writeIndex].meta = vec4<f32>(lodEntry.data.x, lodEntry.data.z, lodEntry.data.w, lodEntry.extra.w);
}
