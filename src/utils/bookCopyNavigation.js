import {
  normalizeFloorId,
  normalizeRackCode,
  normalizeShelfId,
} from '../components/floor-map/navigationGraph.js';

function isUnassigned(value) {
  return (
    value == null ||
    String(value).trim() === '' ||
    String(value).trim().toLowerCase() === 'unassigned'
  );
}

export function getCopiesAtLocation(books, floorId, rackCode, shelfCode = '') {
  const targetFloor = normalizeFloorId(floorId);
  const targetRack = normalizeRackCode(rackCode);
  const targetShelf = shelfCode ? normalizeShelfId(shelfCode) : null;
  if (!targetFloor || !targetRack || (shelfCode && !targetShelf)) return [];

  return (books || [])
    .flatMap((book) =>
      (book.copyLocations || [])
        .filter((copy) => {
          const location = copy.location;
          return (
            location &&
            normalizeFloorId(location.floor_number) === targetFloor &&
            normalizeRackCode(location.rack_number) === targetRack &&
            (!targetShelf ||
              normalizeShelfId(location.shelf_number) === targetShelf)
          );
        })
        .map((copy) => ({ book, copy })),
    )
    .sort((left, right) =>
      String(left.copy.accession_number || '').localeCompare(
        String(right.copy.accession_number || ''),
        undefined,
        { numeric: true, sensitivity: 'base' },
      ),
    );
}

export function createSelectedCopyBook(book, copy) {
  const location = copy?.location;
  if (
    !book ||
    !copy ||
    !location ||
    isUnassigned(location.floor_number) ||
    isUnassigned(location.rack_number) ||
    isUnassigned(location.shelf_number)
  ) {
    return null;
  }

  const floorNumber = Number(location.floor_number);
  const floor =
    floorNumber === 0
      ? 'Ground Floor'
      : floorNumber === 1
        ? 'First Floor'
        : floorNumber === 2
          ? 'Second Floor'
          : `Floor ${location.floor_number}`;

  return {
    ...book,
    floor,
    rack: location.rack_number,
    shelf: location.shelf_number,
    status: copy.status || book.status,
    availability: copy.status || book.availability,
    selectedCopyId: copy.id,
    selectedCopyAccession: copy.accession_number,
  };
}
