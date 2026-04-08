import type { RenderProxyObject, RendererRuleOptions } from "../rendering/types";


function passesRules(object: RenderProxyObject, rules: RendererRuleOptions) {
  const typeBit = 1 << object.typeId;
  return (rules.typeMask & typeBit) !== 0 && object.importance >= rules.minImportance;
}


export class MeshBatcher {
  buildFrameMetrics(objects: RenderProxyObject[], rules: RendererRuleOptions, visibleCount: number) {
    if (!objects.length || visibleCount <= 0) {
      return {
        batchCount: 0,
        materialBucketCount: 0,
        geometryBucketCount: 0,
        stateChanges: 0,
      };
    }

    const eligible = objects.filter((object) => passesRules(object, rules));
    if (!eligible.length) {
      return {
        batchCount: 0,
        materialBucketCount: 0,
        geometryBucketCount: 0,
        stateChanges: 0,
      };
    }

    const materialBuckets = new Set<string>();
    const geometryBuckets = new Set<string>();
    const combinedBuckets = new Set<string>();

    eligible.forEach((object) => {
      const importanceBucket = object.importance >= 0.85 ? 3 : object.importance >= 0.65 ? 2 : object.importance >= 0.4 ? 1 : 0;
      const materialKey = `${object.typeId}:${importanceBucket}`;
      const geometryKey = `${object.proxyKind}`;
      materialBuckets.add(materialKey);
      geometryBuckets.add(geometryKey);
      combinedBuckets.add(`${materialKey}|${geometryKey}`);
    });

    const batchCount = Math.min(visibleCount, combinedBuckets.size);
    const stateChanges = Math.max(0, batchCount - 1) + Math.max(0, materialBuckets.size - 1);

    return {
      batchCount,
      materialBucketCount: materialBuckets.size,
      geometryBucketCount: geometryBuckets.size,
      stateChanges,
    };
  }
}
