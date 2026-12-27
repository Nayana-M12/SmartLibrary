export const FLOOR_ELEVATION = 2.15;
export const FLOOR_ORDER = ['ground', 'first', 'second'];
export const FLOOR_WIDTH_SCALE = 1.8;
export const FLOOR_DEPTH_SCALE = 2;

export function toScenePosition(point, floorId, heightOffset = 0) {
  const floorIndex = Math.max(0, FLOOR_ORDER.indexOf(floorId));
  return [
    ((point.x - 460) / 100) * FLOOR_WIDTH_SCALE,
    floorIndex * FLOOR_ELEVATION + heightOffset,
    ((280 - point.y) / 100) * FLOOR_DEPTH_SCALE,
  ];
}

export function rackSceneDimensions(rack) {
  return {
    length: (Math.max(rack.w, rack.h, 100) / 100) * FLOOR_WIDTH_SCALE,
    depth: 0.46,
  };
}
