struct ObjectMeta {
  bounds: vec4<f32>,
  attrs: vec4<f32>,
  lod: vec4<f32>,
}

struct VisibilityEntry {
  screen: vec4<f32>,
  stats: vec4<f32>,
  lod: vec4<f32>,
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

@group(0) @binding(0) var<storage, read> objects: array<ObjectMeta>;
@group(0) @binding(1) var<storage, read_write> visibility: array<VisibilityEntry>;
@group(0) @binding(2) var<storage, read_write> counters: CounterState;
@group(0) @binding(3) var<uniform> camera: CameraUniforms;

@compute @workgroup_size(64)
fn main(@builtin(global_invocation_id) global_id: vec3<u32>) {
  let index = global_id.x;
  let objectCount = u32(camera.viewport.z);
  if (index >= objectCount) {
    return;
  }

  let object = objects[index];
  let clip = camera.viewProj * vec4<f32>(object.bounds.xyz, 1.0);
  let safeW = max(clip.w, 0.0001);
  let ndc = clip.xyz / safeW;
  let distanceToCamera = distance(object.bounds.xyz, camera.cameraPosition.xyz);
  let projectedRadiusPx = max(2.0, (object.bounds.w / max(distanceToCamera, 1.0)) * camera.viewport.y * 0.58);
  let screenError = projectedRadiusPx * (0.72 + object.attrs.x * 0.42) * max(0.45, object.lod.z);
  let radiusFactor = min(0.38, max(object.bounds.w / max(distanceToCamera, 1.0), projectedRadiusPx / camera.viewport.y));
  let frustumVisible = clip.w > 0.0 && abs(ndc.x) <= 1.08 + radiusFactor && abs(ndc.y) <= 1.08 + radiusFactor && ndc.z >= -1.25 - radiusFactor && ndc.z <= 1.25 + radiusFactor;

  let typeMask = u32(camera.tuning.w + 0.5);
  let typeBit = 1u << u32(object.attrs.z + 0.5);
  let typeVisible = (typeMask & typeBit) != 0u;
  let importanceVisible = object.attrs.x >= camera.tuning.z;
  let ruleVisible = typeVisible && importanceVisible;

  if (frustumVisible && !ruleVisible) {
    _ = atomicAdd(&counters.hiddenByRulesCount, 1u);
    if (!typeVisible) {
      _ = atomicAdd(&counters.hiddenByTypeCount, 1u);
    }
    if (!importanceVisible) {
      _ = atomicAdd(&counters.hiddenByImportanceCount, 1u);
    }
  }

  if (frustumVisible && ruleVisible) {
    _ = atomicAdd(&counters.compactionInputCount, 1u);
  }

  var visibilityState = 0.0;
  if (frustumVisible && !ruleVisible) {
    visibilityState = 1.0;
  } else if (frustumVisible && ruleVisible) {
    visibilityState = 2.0;
  }

  visibility[index].screen = vec4<f32>(ndc.xy, clamp(ndc.z, -1.0, 1.0), visibilityState);
  visibility[index].stats = vec4<f32>(distanceToCamera, projectedRadiusPx, screenError, object.attrs.x);
  visibility[index].lod = vec4<f32>(object.lod.x, object.lod.y, object.attrs.y, object.lod.w);
}
