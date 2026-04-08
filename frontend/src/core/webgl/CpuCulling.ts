import type { CameraFrameState, CullCandidate, RendererRuleOptions, RenderProxyObject } from "../rendering/types";
import {
  computeProjectedRadiusPx,
  computeScreenSpaceError,
  distanceToCamera,
  projectWorldPosition,
} from "../rendering/math";


export interface CpuCullingResult {
  candidates: CullCandidate[];
  visibleCount: number;
  culledCount: number;
  hiddenByRulesCount: number;
  hiddenByTypeCount: number;
  hiddenByImportanceCount: number;
}


function passesRules(object: RenderProxyObject, rules: RendererRuleOptions) {
  const typeBit = 1 << object.typeId;
  const typeVisible = (rules.typeMask & typeBit) !== 0;
  const importanceVisible = object.importance >= rules.minImportance;

  return {
    visible: typeVisible && importanceVisible,
    typeVisible,
    importanceVisible,
  };
}


export class CpuCulling {
  execute(objects: RenderProxyObject[], camera: CameraFrameState, rules: RendererRuleOptions): CpuCullingResult {
    const candidates: CullCandidate[] = [];
    let visibleCount = 0;
    let culledCount = 0;
    let hiddenByRulesCount = 0;
    let hiddenByTypeCount = 0;
    let hiddenByImportanceCount = 0;

    for (const object of objects) {
      const projected = projectWorldPosition(camera.viewProjection, object.bounds.center);
      const distance = distanceToCamera(camera.cameraPosition, object.bounds.center);
      const projectedRadiusPx = computeProjectedRadiusPx(
        object.bounds.radius,
        distance,
        camera.viewportHeight,
      );
      const screenSpaceError = computeScreenSpaceError(
        projectedRadiusPx,
        object.importance,
        object.lod.screenSpaceErrorBias,
      );
      const radiusFactor = Math.min(
        0.38,
        Math.max(object.bounds.radius / Math.max(distance, 1), projectedRadiusPx / camera.viewportHeight),
      );
      const frustumVisible =
        projected.clipW > 0 &&
        Math.abs(projected.ndcX) <= 1.08 + radiusFactor &&
        Math.abs(projected.ndcY) <= 1.08 + radiusFactor &&
        projected.ndcZ >= -1.25 - radiusFactor &&
        projected.ndcZ <= 1.25 + radiusFactor;
      const ruleState = passesRules(object, rules);
      const visible = frustumVisible && ruleState.visible;

      candidates.push({
        object,
        ndcX: projected.ndcX,
        ndcY: projected.ndcY,
        ndcZ: projected.ndcZ,
        clipW: projected.clipW,
        distance,
        projectedRadiusPx,
        screenSpaceError,
        visible,
      });

      if (!frustumVisible) {
        culledCount += 1;
        continue;
      }

      if (!ruleState.visible) {
        hiddenByRulesCount += 1;
        if (!ruleState.typeVisible) {
          hiddenByTypeCount += 1;
        }
        if (!ruleState.importanceVisible) {
          hiddenByImportanceCount += 1;
        }
        continue;
      }

      visibleCount += 1;
    }

    return {
      candidates,
      visibleCount,
      culledCount,
      hiddenByRulesCount,
      hiddenByTypeCount,
      hiddenByImportanceCount,
    };
  }
}
