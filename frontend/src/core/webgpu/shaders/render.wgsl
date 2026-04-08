struct CameraUniforms {
  viewProj: mat4x4<f32>,
  cameraPosition: vec4<f32>,
  viewport: vec4<f32>,
  tuning: vec4<f32>,
}

struct VisibleInstance {
  screen: vec4<f32>,
  meta: vec4<f32>,
}

struct VertexOutput {
  @builtin(position) position: vec4<f32>,
  @location(0) localUv: vec2<f32>,
  @location(1) lod: f32,
  @location(2) importance: f32,
  @location(3) baseHue: f32,
  @location(4) proxyKind: f32,
}

@group(0) @binding(0) var<storage, read> visibleInstances: array<VisibleInstance>;
@group(0) @binding(1) var<uniform> camera: CameraUniforms;

fn corner(index: u32) -> vec2<f32> {
  switch index {
    case 0u: {
      return vec2<f32>(-1.0, -1.0);
    }
    case 1u: {
      return vec2<f32>(1.0, -1.0);
    }
    case 2u: {
      return vec2<f32>(-1.0, 1.0);
    }
    case 3u: {
      return vec2<f32>(-1.0, 1.0);
    }
    case 4u: {
      return vec2<f32>(1.0, -1.0);
    }
    default: {
      return vec2<f32>(1.0, 1.0);
    }
  }
}

@vertex
fn vs_main(@builtin(vertex_index) vertex_index: u32, @builtin(instance_index) instance_index: u32) -> VertexOutput {
  let instance = visibleInstances[instance_index];
  let pixelSize = instance.screen.w;
  let offset = corner(vertex_index);
  let ndcOffset = vec2<f32>(pixelSize / camera.viewport.x * 2.0, pixelSize / camera.viewport.y * 2.0) * offset;

  var out: VertexOutput;
  out.position = vec4<f32>(instance.screen.x + ndcOffset.x, instance.screen.y + ndcOffset.y, instance.screen.z, 1.0);
  out.localUv = offset;
  out.lod = instance.meta.x;
  out.importance = instance.meta.y;
  out.baseHue = instance.meta.z;
  out.proxyKind = instance.meta.w;
  return out;
}

fn color_from_lod(lod: f32, importance: f32, baseHue: f32, proxyKind: f32) -> vec3<f32> {
  let importanceBias = min(0.18, importance * 0.15);
  let hueBias = (baseHue - 0.5) * 0.18;
  var color = vec3<f32>(0.96, 0.34 + importanceBias * 0.2, 0.46 + hueBias * 0.55);

  if (lod < 0.5) {
    color = vec3<f32>(0.32 + importanceBias + hueBias * 0.3, 0.9 + importanceBias * 0.18, 0.7 - hueBias * 0.2);
  } else if (lod < 1.5) {
    color = vec3<f32>(0.98, 0.76 + importanceBias * 0.4 + hueBias * 0.18, 0.28 - hueBias * 0.25 + importanceBias * 0.1);
  }

  if (proxyKind > 2.5) {
    color = mix(color, vec3<f32>(0.62, 0.86, 0.98), 0.12);
  }

  return clamp(color, vec3<f32>(0.0), vec3<f32>(1.0));
}

@fragment
fn fs_main(input: VertexOutput) -> @location(0) vec4<f32> {
  let uv = input.localUv;
  let circle = dot(uv, uv);
  let debugBounds = camera.viewport.w > 0.5;
  if (!debugBounds && circle > 1.0) {
    discard;
  }

  var color = color_from_lod(input.lod, input.importance, input.baseHue, input.proxyKind);
  let border = max(abs(uv.x), abs(uv.y));
  if (debugBounds && border > 0.82) {
    color = mix(color, vec3<f32>(1.0, 1.0, 1.0), 0.4);
  }

  return vec4<f32>(color, 0.9);
}
