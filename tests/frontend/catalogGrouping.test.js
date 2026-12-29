import assert from 'node:assert/strict';
import test from 'node:test';

import {
  catalogBookMatchesQuery,
  groupCatalogBooks,
} from '../../src/utils/catalogGrouping.js';
import {
  computeGraphNavigation,
  formatShelfId,
  formatRackCode,
  normalizeFloorId,
  normalizeRackCode,
  normalizeShelfId,
  resolveRackOnFloor,
} from '../../src/components/floor-map/navigationGraph.js';
import {
  DEMO_FLOOR_LIST,
  FLOOR_LIST,
} from '../../src/components/floor-map/floorLayouts.js';
import {
  createSelectedCopyBook,
  getCopiesAtLocation,
} from '../../src/utils/bookCopyNavigation.js';

function copy(id, accession, status, rack, shelf, floor = 0) {
  return {
    id,
    accession_number: accession,
    status,
    location: rack
      ? {
          location_id: `G-${rack}-${shelf}`,
          floor_number: floor,
          rack_number: rack,
          shelf_number: shelf,
        }
      : { rack_number: 'Unassigned', shelf_number: 'Unassigned' },
  };
}

function record(id, { isbn, edition = '2', publisher = 'Northwind Press', year = '2022', copies = [] }) {
  return {
    id,
    title: 'Systems Design',
    author: 'Rivera, A',
    edition,
    publisher,
    publication_year: year,
    publication_place: 'Delhi',
    pages: '320',
    isbn,
    category: 'Computer Science',
    subject: 'Software systems',
    copyLocations: copies,
  };
}

test('groups verified ISBN variants and aggregates copy counts and locations', () => {
  const books = [
    record(10, {
      isbn: '978-1-23456-789-0',
      copies: [
        copy(1, 'A100', 'Available', 'R-01', 'S-02'),
        copy(2, 'A101', 'Issued', 'R-02', 'S-01'),
      ],
    }),
    record(11, {
      isbn: '978-1-23456-780-7',
      copies: [
        copy(3, 'A102', 'Available', 'R-01', 'S-02'),
        copy(4, 'A103', 'Available', null, null),
      ],
    }),
  ];

  const [group] = groupCatalogBooks(books);
  assert.equal(group.bookIds.length, 2);
  assert.equal(group.totalCopies, 4);
  assert.equal(group.availableCopies, 3);
  assert.equal(group.issuedCopies, 1);
  assert.equal(group.availability, 'Available');
  assert.deepEqual(group.isbns, ['978-1-23456-780-7', '978-1-23456-789-0']);
  assert.deepEqual(
    group.locationSummaries.map(({ label, count }) => [label, count]),
    [
      ['Ground Floor · R-01 · S-02', 2],
      ['Ground Floor · R-02 · S-01', 1],
      ['Unassigned', 1],
    ],
  );
  assert.equal(group.availableCopy.id, 1);
  assert.deepEqual(
    group.copyLocations.map((item) => item.id),
    [1, 2, 3, 4],
  );
});

test('keeps different editions and publisher/year bibliographic records separate', () => {
  const groups = groupCatalogBooks([
    record(20, { isbn: '111', edition: '2' }),
    record(21, { isbn: '222', edition: '3' }),
    record(22, { isbn: '333', edition: '2', publisher: 'Other Press' }),
    record(23, { isbn: '444', edition: '2', year: '2023' }),
  ]);
  assert.equal(groups.length, 4);
});

test('normalizes ISBN punctuation without merging uncertain ISBN variants', () => {
  const groups = groupCatalogBooks([
    record(30, { isbn: '978-1-23456-789-0', publisher: '', year: '' }),
    record(31, { isbn: '9781234567890', publisher: '', year: '' }),
    record(32, { isbn: '9781234567807', publisher: '', year: '' }),
  ]);
  assert.equal(groups.length, 2);
  assert.equal(groups.find((group) => group.bookIds.includes(30)).bookIds.length, 2);
});

test('searches titles, authors, and ISBNs with or without punctuation', () => {
  const book = {
    title: 'Discrete Mathematical Structures',
    author: 'Chandrashekaraiah, D S',
    isbn: '81-7286-548-1',
    isbns: ['81-7286-548-1'],
    subject: '',
    subjects: [],
    category: 'Computer Science',
    categoryValues: ['Computer Science'],
  };

  assert.equal(catalogBookMatchesQuery(book, 'discrete mathematical'), true);
  assert.equal(catalogBookMatchesQuery(book, 'Chandrashekaraiah'), true);
  assert.equal(catalogBookMatchesQuery(book, '8172865481'), true);
  assert.equal(catalogBookMatchesQuery(book, '81-7286-548-1'), true);
  assert.equal(catalogBookMatchesQuery(book, '9780132350884'), false);
});

test('resolves padded physical rack and shelf labels across 2D and 3D maps', () => {
  const rack = resolveRackOnFloor('ground', 'R-01');
  const route = computeGraphNavigation('Ground Floor', 'R-01', 'S-02');

  assert.equal(normalizeRackCode('R-01'), 'R1');
  assert.equal(normalizeFloorId(0), 'ground');
  assert.equal(rack?.id, 'G-R1');
  assert.equal(route?.rack.id, 'G-R1');
  assert.equal(route?.shelfId, 'S2');
  assert.ok(route?.points.length > 1);
  assert.equal(FLOOR_LIST.length, 3);
  assert.equal(DEMO_FLOOR_LIST.length, 3);
  assert.deepEqual(FLOOR_LIST.map((floor) => floor.id), [
    'ground',
    'first',
    'second',
  ]);
  assert.deepEqual(
    DEMO_FLOOR_LIST.map((floor) => floor.id),
    FLOOR_LIST.map((floor) => floor.id),
  );
});

test('routes all ground-floor racks to their matching map access points', () => {
  const expected = [
    ['R-01', 'g-access-r1', 339, 162, 'General Collection Aisle'],
    ['R-02', 'g-access-r2', 434, 162, 'General Collection Aisle'],
    ['R-03', 'g-access-r3', 529, 162, 'General Collection Aisle'],
    ['R-04', 'g-access-r4', 624, 162, 'Current Periodicals Aisle'],
    ['R-05', 'g-access-r5', 700, 218, 'East Aisle'],
    ['R-06', 'g-access-r6', 700, 269, 'East Aisle'],
    ['R-07', 'g-access-r7', 700, 320, 'East Aisle'],
    ['R-08', 'g-access-r8', 700, 371, 'East Aisle'],
  ];

  for (const [rackCode, accessNode, x, y, aisleName] of expected) {
    for (const [shelfCode, shelfId] of [
      ['S-01', 'S1'],
      ['S-02', 'S2'],
      ['S-03', 'S3'],
      ['S-04', 'S4'],
    ]) {
      const route = computeGraphNavigation('Ground Floor', rackCode, shelfCode);

      assert.equal(route?.rack.code, rackCode);
      assert.equal(route?.points[0].id, 'g-entrance');
      assert.equal(route?.points.at(-1).id, accessNode);
      assert.equal(route?.points.at(-1).x, x);
      assert.equal(route?.points.at(-1).y, y);
      assert.equal(route?.shelfId, shelfId);
      assert.equal(route?.routeBreadcrumbs.at(-1), route?.rack.label);
      assert.ok(route?.steps.some((step) => step.includes(aisleName)));
      assert.ok(route?.steps.some((step) => step.includes(`Shelf ${shelfCode}`)));
      assert.equal(
        route?.rack.id,
        `G-R${Number(rackCode.slice(-2))}`,
      );

      const mapRoute = computeGraphNavigation(
        'ground',
        route.rack.id,
        shelfId,
      );
      assert.deepEqual(
        mapRoute?.points.map((point) => point.id),
        route?.points.map((point) => point.id),
      );
      assert.equal(mapRoute?.rack.id, route?.rack.id);
      assert.equal(mapRoute?.shelfId, route?.shelfId);
    }
  }
});

test('routes a catalog location summarized as Floor 1 to its First Floor rack', () => {
  const [book] = groupCatalogBooks([
    record(61, {
      isbn: '9781234567890',
      copies: [copy(960, 'UP-960', 'Available', 'R-08', 'S-01', 1)],
    }),
  ]);
  const route = computeGraphNavigation(book.floor, book.rack, book.shelf);

  assert.equal(book.floor, 'Floor 1');
  assert.equal(route?.floor.id, 'first');
  assert.equal(route?.rack.id, 'F1-R8');
  assert.equal(route?.shelfId, 'S1');
});

test('routes database-style floor labels to every rack and shelf on all floors', () => {
  const floors = [
    ['Ground Floor', 'ground', 'g-entrance'],
    ['Floor 1', 'first', 'f1-stairs'],
    ['Floor 2', 'second', 'f2-stairs'],
  ];

  assert.equal(normalizeFloorId('Floor 0'), 'ground');
  assert.equal(normalizeFloorId('Floor 1'), 'first');
  assert.equal(normalizeFloorId('Floor 2'), 'second');
  assert.equal(normalizeFloorId('Floor 3'), null);

  for (const [floorLabel, floorId, startNodeId] of floors) {
    for (let rackNumber = 1; rackNumber <= 8; rackNumber += 1) {
      const rackCode = `R-${String(rackNumber).padStart(2, '0')}`;
      for (let shelfNumber = 1; shelfNumber <= 4; shelfNumber += 1) {
        const shelfCode = `S-${String(shelfNumber).padStart(2, '0')}`;
        const route = computeGraphNavigation(floorLabel, rackCode, shelfCode);

        assert.ok(route, `${floorLabel} ${rackCode} ${shelfCode} should route`);
        assert.equal(route.floor.id, floorId);
        assert.equal(formatRackCode(route.rack.code), rackCode);
        assert.equal(formatShelfId(route.shelfId), shelfCode);
        assert.equal(route.points[0].id, startNodeId);
        assert.equal(route.points.at(-1).id, route.rack.accessNode);
        if (floorId !== 'ground') {
          assert.equal(route.floorSegments[0].nodes[0].id, 'g-entrance');
          assert.equal(route.floorSegments[0].nodes.at(-1).id, 'g-stairs');
          assert.equal(route.verticalTransition.toFloorId, floorId);
        }
      }
    }
  }
});

test('formats padded and unpadded rack codes consistently', () => {
  for (const [input, expected] of [
    ['R-01', 'R-01'],
    ['R1', 'R-01'],
    ['R-02', 'R-02'],
    ['R2', 'R-02'],
    ['R-03', 'R-03'],
    ['R3', 'R-03'],
    ['R-04', 'R-04'],
    ['R4', 'R-04'],
    ['R-05', 'R-05'],
    ['R5', 'R-05'],
    ['R-06', 'R-06'],
    ['R6', 'R-06'],
    ['R-07', 'R-07'],
    ['R7', 'R-07'],
    ['R-08', 'R-08'],
    ['R8', 'R-08'],
  ]) {
    assert.equal(formatRackCode(input), expected);
  }
  assert.equal(formatShelfId('S2'), 'S-02');
});

test('ignores invalid shelf metadata rather than presenting a false shelf destination', () => {
  const route = computeGraphNavigation('Ground Floor', 'R-01', 'Unassigned');

  assert.equal(normalizeShelfId('S-04'), 'S4');
  assert.equal(normalizeShelfId('Shelf 5'), null);
  assert.equal(route?.rack.id, 'G-R1');
  assert.equal(route?.shelfId, null);
  assert.equal(route?.steps.some((step) => step.includes('Shelf UNASSIGNED')), false);
});

test('keeps copy selection, rack inventory filtering, and copy status tied to one location', () => {
  const [book] = groupCatalogBooks([
    record(40, {
      isbn: '9781234567890',
      copies: [
        copy(801, 'B0801', 'Issued', 'R-05', 'S-02'),
        copy(802, 'B0802', 'Available', 'R-04', 'S-02'),
        copy(803, 'B0803', 'Available', null, null),
      ],
    }),
  ]);
  const actualCopy = book.copyLocations.find((item) => item.id === 801);
  const selectedCopy = createSelectedCopyBook(book, actualCopy);

  assert.equal(selectedCopy.floor, 'Ground Floor');
  assert.equal(selectedCopy.rack, 'R-05');
  assert.equal(selectedCopy.shelf, 'S-02');
  assert.equal(selectedCopy.selectedCopyId, 801);
  assert.equal(selectedCopy.selectedCopyAccession, 'B0801');
  assert.equal(selectedCopy.availability, 'Issued');
  assert.deepEqual(
    getCopiesAtLocation([book], 0, 'R5', 'S2').map(({ copy: item }) => item.id),
    [801],
  );
  assert.deepEqual(getCopiesAtLocation([book], 0, 'R-04', 'S-02').map(({ copy: item }) => item.id), [802]);
  assert.deepEqual(getCopiesAtLocation([book], 0, 'R-05', 'S-02').map(({ copy: item }) => item.id), [801]);
  assert.equal(createSelectedCopyBook(book, book.copyLocations[2]), null);
});

test('does not redirect unsupported rack destinations', () => {
  assert.equal(computeGraphNavigation('Ground Floor', 'R-09', 'S-02'), null);
  assert.equal(computeGraphNavigation('Ground Floor', 'R-05', 'S-02')?.rack.id, 'G-R5');
});

test('resolves upper-floor layouts and reads inventory only at its recorded floor', () => {
  const firstFloorRoute = computeGraphNavigation('First Floor', 'R1', 'S-01');
  const secondFloorRoute = computeGraphNavigation('Second Floor', 'R-01', 'S-02');
  const [book] = groupCatalogBooks([
    record(50, {
      isbn: '9781234567890',
      copies: [
        copy(901, 'UP-901', 'Available', 'R1', 'S-01', 1),
        copy(902, 'UP-902', 'Available', 'R1', 'S-01', 2),
      ],
    }),
  ]);

  assert.equal(firstFloorRoute?.floor.id, 'first');
  assert.equal(firstFloorRoute?.points[0].id, 'f1-stairs');
  assert.equal(firstFloorRoute?.rack.id, 'F1-R1');
  assert.deepEqual(
    firstFloorRoute?.floorSegments.map(({ floorId }) => floorId),
    ['ground', 'first'],
  );
  assert.equal(firstFloorRoute?.floorSegments[0].nodes[0].id, 'g-entrance');
  assert.equal(firstFloorRoute?.floorSegments[0].nodes.at(-1).id, 'g-stairs');
  assert.equal(firstFloorRoute?.floorSegments[1].nodes[0].id, 'f1-stairs');
  assert.equal(firstFloorRoute?.verticalTransition?.toFloorId, 'first');
  assert.ok(firstFloorRoute?.steps.includes('Take the stairs or lift to the First Floor.'));
  assert.equal(secondFloorRoute?.floor.id, 'second');
  assert.equal(secondFloorRoute?.points[0].id, 'f2-stairs');
  assert.equal(secondFloorRoute?.rack.id, 'F2-R1');
  assert.deepEqual(
    secondFloorRoute?.floorSegments.map(({ floorId }) => floorId),
    ['ground', 'second'],
  );
  assert.equal(secondFloorRoute?.floorSegments[0].nodes[0].id, 'g-entrance');
  assert.equal(secondFloorRoute?.floorSegments[0].nodes.at(-1).id, 'g-stairs');
  assert.equal(secondFloorRoute?.floorSegments[1].nodes[0].id, 'f2-stairs');
  assert.equal(secondFloorRoute?.verticalTransition?.toFloorId, 'second');
  assert.ok(secondFloorRoute?.steps.includes('Take the stairs or lift to the Second Floor.'));
  assert.deepEqual(
    getCopiesAtLocation([book], 1, 'R-01', 'S1').map(({ copy: item }) => item.id),
    [901],
  );
  assert.deepEqual(
    getCopiesAtLocation([book], 2, 'R1', 'S-01').map(({ copy: item }) => item.id),
    [902],
  );
});

test('routes every upper-floor rack through the shared entrance and lift segments', () => {
  for (const [floorName, floorId] of [
    ['First Floor', 'first'],
    ['Second Floor', 'second'],
  ]) {
    for (let rackNumber = 1; rackNumber <= 8; rackNumber += 1) {
      const rackCode = `R-${String(rackNumber).padStart(2, '0')}`;
      const route = computeGraphNavigation(floorName, rackCode, 'S-02');

      assert.equal(route?.floor.id, floorId);
      assert.equal(formatRackCode(route?.rack.code), rackCode);
      assert.equal(formatShelfId(route?.shelfId), 'S-02');
      assert.equal(route?.points[0].id, route?.floor.entryPoint.id);
      assert.equal(route?.points.at(-1).id, route?.rack.accessNode);
      assert.equal(route?.floorSegments[0].nodes[0].id, 'g-entrance');
      assert.equal(route?.floorSegments[0].nodes.at(-1).id, 'g-stairs');
      assert.equal(
        route?.floorSegments[1].nodes[0].id,
        route?.floor.entryPoint.id,
      );
      assert.equal(route?.floorSegments[1].nodes.at(-1).id, route?.rack.accessNode);
      assert.equal(route?.verticalTransition?.toFloorId, floorId);
    }
  }
});

test('does not show Ground Floor copies in empty upper-floor inventory', () => {
  const [book] = groupCatalogBooks([
    record(60, {
      isbn: '9781234567890',
      copies: [copy(950, 'G-950', 'Available', 'R-01', 'S-01', 0)],
    }),
  ]);

  assert.deepEqual(getCopiesAtLocation([book], 'first', 'R1'), []);
  assert.deepEqual(getCopiesAtLocation([book], 'second', 'R1', 'S-01'), []);
});

