export const SHELF_BOARD_THICKNESS = 0.055;
export const SHELF_Y_POSITIONS = [1.48, 1.11, 0.74, 0.37];

function hashValue(value) {
  return Array.from(value).reduce(
    (hash, character) => (hash * 31 + character.charCodeAt(0)) % 65521,
    7,
  );
}

export function createBookLayout(rackId, shelfId, length, depth) {
  const shelfIndex = Number(shelfId.slice(1)) - 1;
  const seed = hashValue(`${rackId}-${shelfId}`);
  const usableLength = Math.max(0.55, length - 0.52);
  const count = Math.max(6, Math.floor(usableLength / 0.15));
  const slotWidth = usableLength / count;
  const shelfY = SHELF_Y_POSITIONS[shelfIndex];

  return Array.from({ length: count }, (_, index) => {
    const variation = (seed + index * 37) % 101;
    const width = slotWidth * (0.8 + (variation % 14) / 100);
    const height = 0.19 + (variation % 6) * 0.012;
    const bookDepth = 0.16 + (variation % 10) * 0.01;
    const x = -length / 2 + 0.42 + slotWidth * (index + 0.5);
    const z = -depth / 2 + 0.016 + bookDepth / 2;
    const bottom = shelfY + SHELF_BOARD_THICKNESS / 2 + 0.004;

    return {
      x,
      y: bottom + height / 2,
      z,
      width,
      height,
      depth: bookDepth,
      rotation: (((variation % 5) - 2) * Math.PI) / 900,
      colorIndex: (variation + shelfIndex * 3) % 9,
    };
  });
}
