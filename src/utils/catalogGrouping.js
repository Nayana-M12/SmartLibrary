/** Normalize text conservatively for bibliographic identity checks. */
export function normalizeIdentityText(value) {
  return String(value ?? '')
    .normalize('NFKC')
    .trim()
    .replace(/\s+/g, ' ')
    .toLocaleLowerCase();
}

/** ISBN punctuation varies in accession registers; the digits/letters identify it. */
export function normalizeIsbn(value) {
  return String(value ?? '')
    .normalize('NFKC')
    .replace(/[^a-z0-9]/gi, '')
    .toLocaleUpperCase();
}

export function catalogBookMatchesQuery(book, value) {
  const query = String(value ?? '').trim().toLocaleLowerCase();
  if (!query) return true;
  const normalizedQuery = normalizeIsbn(query);
  const matchesIsbn =
    normalizedQuery.length >= 4 &&
    /\d/.test(normalizedQuery) &&
    (book.isbns || [book.isbn]).some((isbn) =>
      normalizeIsbn(isbn).includes(normalizedQuery),
    );
  return (
    matchesIsbn ||
    [
      book.title,
      book.author,
      book.isbn,
      ...(book.isbns || []),
      book.subject,
      ...(book.subjects || []),
      book.category,
      ...(book.categoryValues || []),
    ]
      .filter(Boolean)
      .some((field) => String(field).toLocaleLowerCase().includes(query))
  );
}

function uniqueValues(values, normalizer = normalizeIdentityText) {
  const found = new Map();
  values.filter(Boolean).forEach((value) => {
    const key = normalizer(value);
    if (key && !found.has(key)) found.set(key, String(value).trim());
  });
  return [...found.values()].sort((a, b) =>
    a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' }),
  );
}

function bookIdentityKey(book) {
  const title = normalizeIdentityText(book.title);
  const author = normalizeIdentityText(book.author);
  const edition = normalizeIdentityText(book.edition);
  const publisher = normalizeIdentityText(book.publisher);
  const year = normalizeIdentityText(book.publication_year);
  const place = normalizeIdentityText(book.publication_place);
  const pages = normalizeIdentityText(book.pages);

  // ISBN differences can represent another edition or printing. Merge them
  // only when the other bibliographic identifiers are complete and agree.
  const strongVariantMatch = Boolean(title && author && edition && publisher && year);
  const identity = [title, author, edition, publisher, year, place, pages];
  if (!strongVariantMatch) identity.push(normalizeIsbn(book.isbn));
  if (!title || !author) identity.push(`record:${book.id}`);
  return JSON.stringify(identity);
}

function copySort(left, right) {
  return String(left.accession_number || '').localeCompare(
    String(right.accession_number || ''),
    undefined,
    { numeric: true, sensitivity: 'base' },
  );
}

function locationParts(location) {
  const assigned = Boolean(
    location &&
      location.rack_number &&
      location.rack_number !== 'Unassigned' &&
      location.shelf_number &&
      location.shelf_number !== 'Unassigned',
  );
  if (!assigned) {
    return {
      key: 'unassigned',
      floor: 'Unassigned',
      floor_number: null,
      rack_number: null,
      shelf_number: null,
      label: 'Unassigned',
    };
  }
  const floor =
    location.floor_number === 0
      ? 'Ground Floor'
      : `Floor ${location.floor_number}`;
  return {
    key: `${location.floor_number}|${location.rack_number}|${location.shelf_number}`,
    floor,
    floor_number: location.floor_number,
    rack_number: location.rack_number,
    shelf_number: location.shelf_number,
    label: `${floor} · ${location.rack_number} · ${location.shelf_number}`,
  };
}

/**
 * Group duplicate bibliographic records while retaining every copy ID.
 * ISBN variants merge only when title, author, edition, publisher, and year
 * all agree; otherwise ISBN is part of the identity key.
 */
export function groupCatalogBooks(books) {
  const groups = new Map();
  for (const book of books || []) {
    const key = bookIdentityKey(book);
    const group = groups.get(key) || { key, records: [] };
    group.records.push(book);
    groups.set(key, group);
  }

  return [...groups.values()].map(({ key, records }) => {
    const representative = records[0];
    const copiesById = new Map();
    for (const record of records) {
      for (const copy of record.copyLocations || []) {
        const copyKey = String(copy.id ?? copy.accession_number ?? '');
        if (!copyKey || copiesById.has(copyKey)) continue;
        copiesById.set(copyKey, { ...copy, book_id: copy.book_id ?? record.id });
      }
    }
    const copyLocations = [...copiesById.values()].sort(copySort);
    const availableCopies = copyLocations.filter(
      (copy) => String(copy.status).toLocaleLowerCase() === 'available',
    );
    const issuedCopies = copyLocations.filter(
      (copy) => String(copy.status).toLocaleLowerCase() === 'issued',
    );
    const locationCounts = new Map();
    for (const copy of copyLocations) {
      const parts = locationParts(copy.location);
      const summary = locationCounts.get(parts.key) || { ...parts, count: 0 };
      summary.count += 1;
      locationCounts.set(parts.key, summary);
    }
    const locationSummaries = [...locationCounts.values()].sort((a, b) =>
      a.label.localeCompare(b.label, undefined, {
        numeric: true,
        sensitivity: 'base',
      }),
    );
    const assignedCopy = copyLocations.find(
      (copy) => locationParts(copy.location).key !== 'unassigned',
    );
    const preferredCopy =
      availableCopies.find(
        (copy) => locationParts(copy.location).key !== 'unassigned',
      ) ||
      availableCopies[0] ||
      assignedCopy ||
      copyLocations[0];
    const preferredLocation = preferredCopy?.location;
    const categories = uniqueValues(records.map((record) => record.category));
    const subjects = uniqueValues(records.map((record) => record.subject));
    const isbns = uniqueValues(
      records.map((record) => record.isbn),
      normalizeIsbn,
    );

    return {
      ...representative,
      id: representative.id,
      identityKey: key,
      bookIds: records.map((record) => record.id),
      bookRecords: records,
      isbn: isbns[0] || null,
      isbns,
      category: categories.join(' · ') || 'Uncategorized',
      categoryValues: categories,
      subject: subjects.join(' · '),
      subjects,
      totalCopies: copyLocations.length,
      availableCopies: availableCopies.length,
      issuedCopies: issuedCopies.length,
      availability:
        availableCopies.length > 0
          ? 'Available'
          : issuedCopies.length > 0
            ? 'Issued'
            : 'Unavailable',
      availableCopy: availableCopies[0] || null,
      availableCopyId: availableCopies[0]?.id || null,
      copyLocations,
      locationSummaries,
      floor:
        preferredLocation && locationParts(preferredLocation).key !== 'unassigned'
          ? locationParts(preferredLocation).floor
          : 'Unassigned',
      rack:
        preferredLocation && locationParts(preferredLocation).key !== 'unassigned'
          ? preferredLocation.rack_number
          : 'Unassigned',
      shelf:
        preferredLocation && locationParts(preferredLocation).key !== 'unassigned'
          ? preferredLocation.shelf_number
          : 'Unassigned',
    };
  });
}
