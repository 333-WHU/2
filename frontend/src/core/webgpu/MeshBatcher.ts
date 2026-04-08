import type { RenderProxyObject, RendererRuleOptions } from "../rendering/types";


interface CachedBucketMetrics {
  combinedBucketCount: number;
  materialBucketCount: number;
  geometryBucketCount: number;
}


function passesRules(object: RenderProxyObject, rules: RendererRuleOptions) {
  const typeBit = 1 << object.typeId;
  return (rules.typeMask & typeBit) !== 0 && object.importance >= rules.minImportance;
}


function createRuleKey(rules: RendererRuleOptions) {
  return `${rules.typeMask}:${rules.minImportance}`;
}


export class MeshBatcher {
  private lastObjects: RenderProxyObject[] | null = null;
  private lastRuleKey = "";
  private lastMetrics: CachedBucketMetrics = {
    combinedBucketCount: 0,
    materialBucketCount: 0,
    geometryBucketCount: 0,
  };

  buildFrameMetrics(objects: RenderProxyObject[], rules: RendererRuleOptions, visibleCount: number) {
    if (!objects.length || visibleCount <= 0) {
      return {
        batchCount: 0,
        materialBucketCount: 0,
        geometryBucketCount: 0,
        stateChanges: 0,
      };
    }

    const metrics = this.getBucketMetrics(objects, rules);
    if (metrics.combinedBucketCount === 0) {
      return {
        batchCount: 0,
        materialBucketCount: 0,
        geometryBucketCount: 0,
        stateChanges: 0,
      };
    }

    const batchCount = Math.min(visibleCount, metrics.combinedBucketCount);
    const stateChanges = Math.max(0, batchCount - 1) + Math.max(0, metrics.materialBucketCount - 1);

    return {
      batchCount,
      materialBucketCount: metrics.materialBucketCount,
      geometryBucketCount: metrics.geometryBucketCount,
      stateChanges,
    };
  }

  private getBucketMetrics(objects: RenderProxyObject[], rules: RendererRuleOptions) {
    const ruleKey = createRuleKey(rules);
    if (this.lastObjects === objects && this.lastRuleKey === ruleKey) {
      return this.lastMetrics;
    }

    const materialBuckets = new Set<string>();
    const geometryBuckets = new Set<string>();
    const combinedBuckets = new Set<string>();

    objects.forEach((object) => {
      if (!passesRules(object, rules)) {
        return;
      }

      const importanceBucket = object.importance >= 0.85 ? 3 : object.importance >= 0.65 ? 2 : object.importance >= 0.4 ? 1 : 0;
      const materialKey = `${object.typeId}:${importanceBucket}`;
      const geometryKey = `${object.proxyKind}`;
      materialBuckets.add(materialKey);
      geometryBuckets.add(geometryKey);
      combinedBuckets.add(`${materialKey}|${geometryKey}`);
    });

    this.lastObjects = objects;
    this.lastRuleKey = ruleKey;
    this.lastMetrics = {
      combinedBucketCount: combinedBuckets.size,
      materialBucketCount: materialBuckets.size,
      geometryBucketCount: geometryBuckets.size,
    };

    return this.lastMetrics;
  }
}