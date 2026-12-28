import assert from 'node:assert/strict';
import test from 'node:test';

import {
  catalogBookMatchesQuery,
  groupCatalogBooks,
} from '../../src/utils/catalogGrouping.js';
import {
  computeGraphNavigation,
  normalizeRackCode,
  resolveRackOnFloor,
} from '../../src/components/floor-map/navigationGraph.js';
import {
  DEMO_FLOOR_LIST,
  FLOOR_LIST,
} from '../../src/components/floor-map/floorLayouts.js';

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
  assert.equal(rack?.id, 'G-R1');
  assert.equal(route?.rack.id, 'G-R1');
  assert.equal(route?.shelfId, 'S2');
  assert.ok(route?.points.length > 1);
  assert.equal(FLOOR_LIST.length, 1);
  assert.equal(DEMO_FLOOR_LIST.length, 3);
});

