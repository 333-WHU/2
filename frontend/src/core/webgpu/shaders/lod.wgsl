struct VisibilityEntry {
  screen: vec4<f32>,
  stats: vec4<f32>,
  lod: vec4<f32>,
}

struct LodEntry {
  data: vec4<f32>,
  extra: vec4<f32>,
}

struct CameraUniforms {
  viewProj: mat4x4<f32>,
  cameraPosition: vec4<f32>,
  viewport: vec4<f32>,
  tuning: vec4<f32>,
}

@group(0) @binding(0) var<storage, read> visibility: array<VisibilityEntry>;
@group(0) @binding(1) var<storage, read_write> lodOut: array<LodEntry>;
@group(0) @binding(2) var<uniform> camera: CameraUniforms;

@compute @workgroup_size(64)
fn main(@builtin(global_invocation_id) global_id: vec3<u32>) {
  let index = global_id.x;
  let objectCount = u32(camera.viewport.z);
  if (index >= objectCount) {
    return;
  }

  let visibilityEntry = visibility[index];
  if (visibilityEntry.screen.w < 1.5) {
    lodOut[index].data = vec4<f32>(-1.0, 0.0, 0.0, 0.0);
    lodOut[index].extra = vec4<f32>(0.0);
    return;
  }

  let importance = visibilityEntry.stats.w;
  let nearDistance = visibilityEntry.lod.x * (1.0 + importance * 0.32);
  let midDistance = visibilityEntry.lod.y * (1.0 + importance * 0.18);
  let distanceToCamera = visibilityEntry.stats.x;
  let screenError = visibilityEntry.stats.z;

  var lodLevel = 2.0;
  if (distanceToCamera <= nearDistance || screenError >= camera.tuning.x) {
    lodLevel = 0.0;
  } else if (distanceToCamera <= midDistance || screenError >= camera.tuning.y) {
    lodLevel = 1.0;
  }

  var pointSize = 6.0;
  var maxSize = 12.0;
  var derivedScale = 0.34;
  if (lodLevel < 0.5) {
    pointSize = 15.0;
    maxSize = 28.0;
    derivedScale = 0.42;
  } else if (lodLevel < 1.5) {
    pointSize = 10.0;
    maxSize = 18.0;
    derivedScale = 0.34;
  }

  pointSize = min(maxSize, max(pointSize, visibilityEntry.stats.y * derivedScale));
  if (camera.viewport.w > 0.5) {
    pointSize = pointSize * 1.3;
  }

  lodOut[index].data = vec4<f32>(lodLevel, pointSize, importance, visibilityEntry.lod.z);
  lodOut[index].extra = vec4<f32>(visibilityEntry.screen.z, distanceToCamera, visibilityEntry.stats.y, visibilityEntry.lod.w);
}
