import { buildGpuObjectArray } from "../rendering/math";
import type { RenderProxyObject } from "../rendering/types";
import type { BufferWriteRange } from "./BufferUpdateProfiler";


export interface InstanceUploadPlan {
  data: Float32Array;
  dirtyRange?: BufferWriteRange;
  changed: boolean;
}


function findDirtyRange(previous: Float32Array, next: Float32Array): BufferWriteRange | undefined {
  if (previous.length !== next.length) {
    return { offset: 0, size: next.byteLength };
  }

  let firstChanged = -1;
  let lastChanged = -1;

  for (let index = 0; index < next.length; index += 1) {
    if (previous[index] !== next[index]) {
      if (firstChanged === -1) {
        firstChanged = index;
      }
      lastChanged = index;
    }
  }

  if (firstChanged === -1 || lastChanged === -1) {
    return undefined;
  }

  return {
    offset: firstChanged * 4,
    size: (lastChanged - firstChanged + 1) * 4,
  };
}


export class InstanceManager {
  private objects: RenderProxyObject[] = [];
  private packedObjects = new Float32Array();
  private uploadPlan: InstanceUploadPlan = {
    data: new Float32Array(),
    changed: false,
  };

  setObjects(objects: RenderProxyObject[]) {
    const nextPackedObjects = buildGpuObjectArray(objects);
    const dirtyRange = findDirtyRange(this.packedObjects, nextPackedObjects);
    this.objects = objects;
    this.packedObjects = nextPackedObjects;
    this.uploadPlan = {
      data: this.packedObjects,
      dirtyRange,
      changed: dirtyRange !== undefined,
    };
  }

  getObjects() {
    return this.objects;
  }

  getObjectCount() {
    return this.objects.length;
  }

  consumeUploadPlan(): InstanceUploadPlan {
    const plan = this.uploadPlan;
    this.uploadPlan = {
      data: this.packedObjects,
      changed: false,
    };
    return plan;
  }
}
