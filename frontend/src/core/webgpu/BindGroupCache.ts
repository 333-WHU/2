interface BindGroupCacheEntry {
  bindGroup: GPUBindGroup;
}


type BindGroupEntryLike = any;


interface BindGroupRequest {
  key: string;
  label: string;
  layout: GPUBindGroupLayout;
  entries: BindGroupEntryLike[];
}


export class BindGroupCache {
  private readonly entries = new Map<string, BindGroupCacheEntry>();
  private readonly objectIds = new WeakMap<object, number>();
  private nextObjectId = 1;

  buildKey(parts: Array<string | number | GPUBuffer | GPUBindGroupLayout>) {
    return parts
      .map((part) => {
        if (typeof part === "string" || typeof part === "number") {
          return String(part);
        }
        return `gpu-${this.getObjectId(part)}`;
      })
      .join("|");
  }

  getOrCreate(device: GPUDevice, request: BindGroupRequest) {
    const cached = this.entries.get(request.key);
    if (cached) {
      return cached.bindGroup;
    }

    const bindGroup = device.createBindGroup({
      label: request.label,
      layout: request.layout,
      entries: request.entries,
    });

    this.entries.set(request.key, { bindGroup });
    return bindGroup;
  }

  size() {
    return this.entries.size;
  }

  clear() {
    this.entries.clear();
  }

  private getObjectId(value: object) {
    const existing = this.objectIds.get(value);
    if (existing) {
      return existing;
    }

    const next = this.nextObjectId;
    this.nextObjectId += 1;
    this.objectIds.set(value, next);
    return next;
  }
}
