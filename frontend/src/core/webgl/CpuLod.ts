import type { CullCandidate, RendererDebugOptions, ScheduledInstance } from "../rendering/types";
import { getObjectColor, getScreenPointSize, selectLodLevel } from "../rendering/math";


export interface CpuLodResult {
  scheduled: ScheduledInstance[];
  lod0Count: number;
  lod1Count: number;
  lod2Count: number;
}


export class CpuLod {
  execute(candidates: CullCandidate[], debugOptions: RendererDebugOptions): CpuLodResult {
    const scheduled: ScheduledInstance[] = [];
    let lod0Count = 0;
    let lod1Count = 0;
    let lod2Count = 0;

    for (const candidate of candidates) {
      if (!candidate.visible) {
        continue;
      }

      const lod = selectLodLevel(
        candidate.object,
        candidate.distance,
        candidate.screenSpaceError,
      );

      if (lod === 0) {
        lod0Count += 1;
      } else if (lod === 1) {
        lod1Count += 1;
      } else {
        lod2Count += 1;
      }

      scheduled.push({
        id: candidate.object.id,
        assetId: candidate.object.assetId,
        lod,
        ndcX: candidate.ndcX,
        ndcY: candidate.ndcY,
        ndcZ: candidate.ndcZ,
        pointSize: getScreenPointSize(lod, debugOptions.showBoundingBoxes, candidate.projectedRadiusPx),
        color: getObjectColor(
          lod,
          candidate.object.importance,
          debugOptions.debugLodColors ? candidate.object.baseHue : 0.5,
        ),
        visible: true,
        distance: candidate.distance,
        importance: candidate.object.importance,
        projectedRadiusPx: candidate.projectedRadiusPx,
        proxyKind: candidate.object.proxyKind,
      });
    }

    return {
      scheduled,
      lod0Count,
      lod1Count,
      lod2Count,
    };
  }
}
