export interface ArtPoint { x: number; y: number; }

export interface ArtRegistration {
  sourceA: ArtPoint;
  sourceB: ArtPoint;
  targetA: ArtPoint;
  targetB: ArtPoint;
  scaleMultiplier?: number;
  rotationOffsetDegrees?: number;
  offsetX?: number;
  offsetY?: number;
  canvasSize?: number;
}

export interface ArtTransform {
  scale: number;
  rotation: number;
  translateX: number;
  translateY: number;
}

/** Returns a uniform scale, rotation and translation mapping two source anchors to two canvas anchors. */
export function solveArtRegistration(registration: ArtRegistration): ArtTransform {
  const { sourceA, sourceB, targetA, targetB } = registration;
  const canvasSize = registration.canvasSize ?? 1024;
  const scaleMultiplier = registration.scaleMultiplier ?? 1;
  const rotationOffset = registration.rotationOffsetDegrees ?? 0;
  if (![canvasSize, scaleMultiplier, rotationOffset, registration.offsetX ?? 0, registration.offsetY ?? 0].every(Number.isFinite)
    || canvasSize <= 0 || scaleMultiplier <= 0) throw new Error('Os ajustes de registro precisam ser números finitos e positivos.');
  const sourceDx = sourceB.x - sourceA.x;
  const sourceDy = sourceB.y - sourceA.y;
  const targetDx = (targetB.x - targetA.x) * canvasSize;
  const targetDy = (targetB.y - targetA.y) * canvasSize;
  const sourceDistance = Math.hypot(sourceDx, sourceDy);
  const targetDistance = Math.hypot(targetDx, targetDy);
  if (sourceDistance < 1 || targetDistance < 1) throw new Error('Os dois pares de âncoras precisam estar separados.');

  const scale = targetDistance / sourceDistance * scaleMultiplier;
  const rotation = Math.atan2(targetDy, targetDx) - Math.atan2(sourceDy, sourceDx)
    + rotationOffset * Math.PI / 180;
  const cosine = Math.cos(rotation);
  const sine = Math.sin(rotation);
  const offsetX = registration.offsetX ?? 0;
  const offsetY = registration.offsetY ?? 0;
  const translateX = targetA.x * canvasSize + offsetX
    - scale * (cosine * sourceA.x - sine * sourceA.y);
  const translateY = targetA.y * canvasSize + offsetY
    - scale * (sine * sourceA.x + cosine * sourceA.y);
  return { scale, rotation, translateX, translateY };
}

export function transformArtPoint(point: ArtPoint, transform: ArtTransform): ArtPoint {
  const cosine = Math.cos(transform.rotation);
  const sine = Math.sin(transform.rotation);
  return {
    x: transform.translateX + transform.scale * (cosine * point.x - sine * point.y),
    y: transform.translateY + transform.scale * (sine * point.x + cosine * point.y),
  };
}

/** Clears only the seed-connected region within the chosen RGB tolerance. */
export function clearConnectedColor(data: Uint8ClampedArray, width: number, height: number,
  seedX: number, seedY: number, tolerance: number): number {
  const x = Math.floor(seedX);
  const y = Math.floor(seedY);
  if (x < 0 || y < 0 || x >= width || y >= height) return 0;
  const seed = (y * width + x) * 4;
  const red = data[seed]; const green = data[seed + 1]; const blue = data[seed + 2];
  if (data[seed + 3] === 0) return 0;
  const limit = Math.max(0, tolerance) ** 2 * 3;
  const visited = new Uint8Array(width * height);
  const queue = new Int32Array(width * height);
  let read = 0; let write = 0; let changed = 0;
  queue[write++] = y * width + x; visited[y * width + x] = 1;
  while (read < write) {
    const index = queue[read++]; const pixel = index * 4;
    const dr = data[pixel] - red; const dg = data[pixel + 1] - green; const db = data[pixel + 2] - blue;
    if (dr * dr + dg * dg + db * db > limit || data[pixel + 3] === 0) continue;
    data[pixel + 3] = 0; changed++;
    const px = index % width; const py = Math.floor(index / width);
    for (const next of [px > 0 ? index - 1 : -1, px + 1 < width ? index + 1 : -1,
      py > 0 ? index - width : -1, py + 1 < height ? index + width : -1]) {
      if (next >= 0 && !visited[next]) { visited[next] = 1; queue[write++] = next; }
    }
  }
  return changed;
}

export function selectConnectedColor(data: Uint8ClampedArray, width: number, height: number,
  seedX: number, seedY: number, tolerance: number): Uint8ClampedArray {
  const mask = new Uint8ClampedArray(width * height * 4);
  const x = Math.floor(seedX); const y = Math.floor(seedY);
  if (x < 0 || y < 0 || x >= width || y >= height) return mask;
  const seed = (y * width + x) * 4;
  const red = data[seed]; const green = data[seed + 1]; const blue = data[seed + 2];
  if (data[seed + 3] === 0) return mask;
  const limit = Math.max(0, tolerance) ** 2 * 3;
  const visited = new Uint8Array(width * height); const queue = new Int32Array(width * height);
  let read = 0; let write = 0;
  queue[write++] = y * width + x; visited[y * width + x] = 1;
  while (read < write) {
    const index = queue[read++]; const pixel = index * 4;
    const dr = data[pixel] - red; const dg = data[pixel + 1] - green; const db = data[pixel + 2] - blue;
    if (dr * dr + dg * dg + db * db > limit || data[pixel + 3] === 0) continue;
    mask[pixel] = mask[pixel + 1] = mask[pixel + 2] = 255; mask[pixel + 3] = data[pixel + 3];
    const px = index % width; const py = Math.floor(index / width);
    for (const next of [px > 0 ? index - 1 : -1, px + 1 < width ? index + 1 : -1,
      py > 0 ? index - width : -1, py + 1 < height ? index + width : -1]) {
      if (next >= 0 && !visited[next]) { visited[next] = 1; queue[write++] = next; }
    }
  }
  return mask;
}
