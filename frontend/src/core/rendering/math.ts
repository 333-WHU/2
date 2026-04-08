import { Cartesian3, Matrix4, Viewer } from "cesium";

import type {
  CameraFrameState,
  LodLevel,
  ProxyObjectKind,
  RenderProxyObject,
} from "./types";


export function extractViewProjectionMatrix(viewer: Viewer) {
  const viewProjection = Matrix4.multiply(
    viewer.camera.frustum.projectionMatrix,
    viewer.camera.viewMatrix,
    new Matrix4(),
  );
  return Float32Array.from(Matrix4.toArray(viewProjection, new Array<number>(16)));
}


export function createCameraFrameState(viewer: Viewer, viewportWidth: number, viewportHeight: number): CameraFrameState {
  const cameraPosition = viewer.camera.positionWC;

  return {
    viewProjection: extractViewProjectionMatrix(viewer),
    viewportWidth,
    viewportHeight,
    cameraPosition: [cameraPosition.x, cameraPosition.y, cameraPosition.z],
    timeMs: performance.now(),
  };
}


export function projectWorldPosition(viewProjection: Float32Array, position: [number, number, number]) {
  const [x, y, z] = position;

  const clipX = viewProjection[0] * x + viewProjection[4] * y + viewProjection[8] * z + viewProjection[12];
  const clipY = viewProjection[1] * x + viewProjection[5] * y + viewProjection[9] * z + viewProjection[13];
  const clipZ = viewProjection[2] * x + viewProjection[6] * y + viewProjection[10] * z + viewProjection[14];
  const clipW = viewProjection[3] * x + viewProjection[7] * y + viewProjection[11] * z + viewProjection[15];

  return {
    clipX,
    clipY,
    clipZ,
    clipW,
    ndcX: clipW === 0 ? 0 : clipX / clipW,
    ndcY: clipW === 0 ? 0 : clipY / clipW,
    ndcZ: clipW === 0 ? 0 : clipZ / clipW,
  };
}


export function distanceToCamera(cameraPosition: [number, number, number], position: [number, number, number]) {
  const dx = position[0] - cameraPosition[0];
  const dy = position[1] - cameraPosition[1];
  const dz = position[2] - cameraPosition[2];

  return Math.sqrt(dx * dx + dy * dy + dz * dz);
}


export function computeProjectedRadiusPx(
  radius: number,
  distance: number,
  viewportHeight: number,
) {
  return Math.max(2, (radius / Math.max(distance, 1)) * viewportHeight * 0.58);
}


export function computeScreenSpaceError(
  projectedRadiusPx: number,
  importance: number,
  screenSpaceErrorBias: number,
) {
  return projectedRadiusPx * (0.72 + importance * 0.42) * Math.max(0.45, screenSpaceErrorBias);
}


export function selectLodLevel(
  object: RenderProxyObject,
  distance: number,
  screenSpaceError: number,
): LodLevel {
  const importanceDistanceBoost = 1 + object.importance * 0.32;
  const nearDistance = object.lod.nearDistance * importanceDistanceBoost;
  const midDistance = object.lod.midDistance * (1 + object.importance * 0.18);
  const lod0Sse = 48 * object.lod.screenSpaceErrorBias;
  const lod1Sse = 22 * object.lod.screenSpaceErrorBias;

  if (distance <= nearDistance || screenSpaceError >= lod0Sse) {
    return 0;
  }

  if (distance <= midDistance || screenSpaceError >= lod1Sse) {
    return 1;
  }

  return 2;
}


export function getObjectColor(
  lod: LodLevel,
  importance: number,
  baseHue: number,
  alpha = 0.9,
): [number, number, number, number] {
  const importanceBias = Math.min(0.18, importance * 0.15);
  const hueBias = (baseHue - 0.5) * 0.18;

  if (lod === 0) {
    return [
      Math.min(1, 0.32 + importanceBias + hueBias * 0.3),
      Math.min(1, 0.9 + importanceBias * 0.18),
      Math.max(0, 0.7 - hueBias * 0.2),
      alpha,
    ];
  }

  if (lod === 1) {
    return [
      0.98,
      Math.min(1, 0.76 + importanceBias * 0.4 + hueBias * 0.18),
      Math.min(1, 0.28 - hueBias * 0.25 + importanceBias * 0.1),
      alpha,
    ];
  }

  return [
    0.96,
    Math.min(1, 0.34 + importanceBias * 0.2),
    Math.min(1, 0.46 + hueBias * 0.55),
    alpha,
  ];
}


export function buildGpuObjectArray(objects: RenderProxyObject[]) {
  const packed = new Float32Array(objects.length * 12);

  objects.forEach((object, index) => {
    const offset = index * 12;
    packed[offset + 0] = object.bounds.center[0];
    packed[offset + 1] = object.bounds.center[1];
    packed[offset + 2] = object.bounds.center[2];
    packed[offset + 3] = object.bounds.radius;
    packed[offset + 4] = object.importance;
    packed[offset + 5] = object.baseHue;
    packed[offset + 6] = object.typeId;
    packed[offset + 7] = object.assetId;
    packed[offset + 8] = object.lod.nearDistance;
    packed[offset + 9] = object.lod.midDistance;
    packed[offset + 10] = object.lod.screenSpaceErrorBias;
    packed[offset + 11] = proxyKindToId(object.proxyKind);
  });

  return packed;
}


export function getScreenPointSize(
  lod: LodLevel,
  debugBounds: boolean,
  projectedRadiusPx: number,
) {
  const base = lod === 0 ? 15 : lod === 1 ? 10 : 6;
  const maxSize = lod === 0 ? 28 : lod === 1 ? 18 : 12;
  const derived = Math.min(maxSize, Math.max(base, projectedRadiusPx * (lod === 0 ? 0.42 : 0.34)));
  return debugBounds ? derived * 1.3 : derived;
}


export function clampViewport(canvas: HTMLCanvasElement) {
  const width = Math.max(1, Math.floor(canvas.clientWidth * window.devicePixelRatio));
  const height = Math.max(1, Math.floor(canvas.clientHeight * window.devicePixelRatio));

  if (canvas.width !== width) {
    canvas.width = width;
  }

  if (canvas.height !== height) {
    canvas.height = height;
  }

  return { width, height };
}


export function cartesianToTuple(position: Cartesian3): [number, number, number] {
  return [position.x, position.y, position.z];
}


export function proxyKindToId(proxyKind: ProxyObjectKind) {
  switch (proxyKind) {
    case "building-instance":
      return 0;
    case "mesh-instance":
      return 1;
    case "bbox-proxy":
      return 2;
    case "tile-proxy":
      return 3;
    default:
      return 0;
  }
}
