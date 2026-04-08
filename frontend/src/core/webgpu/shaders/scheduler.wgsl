struct CounterState {
  visibleCount: atomic<u32>,
  lod0Count: atomic<u32>,
  lod1Count: atomic<u32>,
  lod2Count: atomic<u32>,
}

@group(0) @binding(0) var<storage, read_write> counters: CounterState;
@group(0) @binding(1) var<storage, read_write> indirectArgs: array<u32, 4>;

@compute @workgroup_size(1)
fn main(@builtin(global_invocation_id) global_id: vec3<u32>) {
  if (global_id.x > 0u) {
    return;
  }

  indirectArgs[0] = 6u;
  indirectArgs[1] = atomicLoad(&counters.visibleCount);
  indirectArgs[2] = 0u;
  indirectArgs[3] = 0u;
}
