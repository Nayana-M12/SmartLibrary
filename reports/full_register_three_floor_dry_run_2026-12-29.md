# Full Accession Register: Three-Floor Inventory Dry Run

**Date:** 2026-12-29
**Status:** Read-only audit and proposal. No database, ODS, importer, or application changes were made.

## Scope and method

- Parsed the original and filtered ODS files with the project's ODS parser.
- Queried the live backend API (`/books/catalog`, `/categories/`, and `/library-locations/`) for database-backed counts and copy locations.
- Compared accession numbers after trimming whitespace and case-folding.
- Exercised the existing importer against a disposable in-memory SQLite snapshot seeded from the API response. No production database connection or write was used.
- Checked source field lengths against the existing SQLAlchemy model column limits.

The counts below reflect the API snapshot queried for this audit. The ODS source has no floor, rack, or shelf assignment fields; all upper-floor locations below are proposals, not source-of-truth locations.

## 1. Source and current database reconciliation

| Measure | Count |
|---|---:|
| Original accession-register rows | 15,570 |
| Unique original accession numbers | 15,570 |
| Rows in the currently filtered ODS | 5,000 |
| Unique database copy accession numbers | 5,000 |
| Filtered ODS accession set equals database copy set | Yes |
| Original accessions already in the database | 5,000 |
| Original accessions not yet in the database | 10,570 |
| Duplicate accession keys in original ODS | 0 |
| Database accessions absent from original ODS | 0 |

The current API reports **311 book records**, **5,000 physical copies**, **18 categories**, and **33 registered locations** (one unassigned location plus 32 Ground Floor rack/shelf locations). Copy status is 4,998 Available and 2 Issued. All 5,000 copies are on Ground Floor.

The importer dry run matched the 10,569 eligible remaining rows as **496 new book records** and **10,569 new physical copies**. It would add two collection categories, `AIT-CH` and `AIT-GB`; blank collection codes currently fall back to the existing `Book Bank` category. The simulated resulting totals are 807 book records, 15,569 copies, and 20 categories. The simulated new copies remain unassigned because the current importer deliberately creates them with a NULL copy-level location.

## 2. Missing fields, eligibility, and exclusions

| Field | Missing values in original (15,570 rows) |
|---|---:|
| Accession number / Barcode Number | 0 |
| Title | 0 |
| Author | 1 |
| ISBN | 6,959 |
| Edition | 6,729 |
| Year | 22 |
| Place | 25 |
| Pages | 6 |
| Call number | 53 |
| Subject | 2 |
| Collection code (`ccode`) | 237 |
| Price | 15,364 |
| Publisher | 0 |
| Item Type | 0 |

**Eligible new copies: 10,569.** One otherwise unique row is held for review because its Author field is blank; the existing importer would substitute `"Unknown"`, which would fabricate metadata. Missing ISBNs do not exclude records: all 6,959 missing-ISBN rows are in the remaining set and were accepted by the dry-run matching logic. Missing edition, year, call number, subject, or collection code also did not exclude a row. No source value exceeded the corresponding model field length checked.

The held row is accession `B12330`, title `Compilers`, collection code `AIT-CS`, subject `Compilers`, call number `005.43 AHO`.

ISBN and call-number gaps overlap; they are not mutually exclusive:

| Dataset portion | Both missing | ISBN missing only | Call number missing only | Neither missing |
|---|---:|---:|---:|---:|
| Original (15,570 rows) | 5 | 6,954 | 48 | 8,563 |
| Remaining (10,570 rows) | 5 | 6,954 | 48 | 3,563 |

The 5 overlapping rows are counted once in this cross-tab. The 5,000 already imported rows have both fields populated.

### Reconciliation

`15,570 original rows = 5,000 already imported + 10,569 eligible new copies + 1 held for review + 0 duplicate excess rows`

## 3. Available collection and subject metadata

- The source has 20 distinct nonblank collection-code values and 237 rows with a blank collection code. There is no separate Department column; `ccode` is the available collection/department-like field.
- Current database categories: `AIT-AE`, `AIT-AU`, `AIT-BT`, `AIT-CS`, `AIT-CTM`, `AIT-CV`, `AIT-EC`, `AIT-EE`, `AIT-IS`, `AIT-MA`, `AIT-ME`, `AIT-MN`, `AIT-MS`, `AIT-MT`, `AIT-PH`, `Book Bank`, `Issue Libr`, `MAT`.
- Additional nonblank source codes not currently represented as categories: `AIT-CH` and `AIT-GB`.
- There are 556 distinct nonblank Subject values in the source.
- The source uses one Item Type value: `AIT-Engineering Book Bank Books`.

Remaining rows by collection code (blank shown explicitly):

| Collection code | Remaining rows |
|---|---:|
| AIT-MA | 1,420 |
| AIT-CS | 1,376 |
| AIT-EC | 1,185 |
| AIT-EE | 1,090 |
| AIT-ME | 939 |
| AIT-IS | 787 |
| AIT-CV | 749 |
| AIT-CH | 423 |
| AIT-MT | 402 |
| AIT-PH | 401 |
| AIT-AE | 399 |
| AIT-AU | 365 |
| AIT-BT | 268 |
| Blank | 232 |
| AIT-CTM | 227 |
| Book Bank | 180 |
| AIT-MS | 100 |
| AIT-MN | 25 |
| AIT-GB | 2 |
| **Total remaining** | **10,570** |

## 4. Actual and proposed floor inventory

### Ground Floor: actual, preserve as-is

The following are API-confirmed current copy counts. No Ground Floor assignment is proposed to change.

| Rack | S-01 | S-02 | S-03 | S-04 | Rack total |
|---|---:|---:|---:|---:|---:|
| R-01 | 313 | 309 | 308 | 316 | 1,246 |
| R-02 | 317 | 288 | 357 | 283 | 1,245 |
| R-03 | 327 | 314 | 307 | 319 | 1,267 |
| R-04 | 304 | 311 | 314 | 313 | 1,242 |
| R-05 | 0 | 0 | 0 | 0 | 0 |
| R-06 | 0 | 0 | 0 | 0 | 0 |
| R-07 | 0 | 0 | 0 | 0 | 0 |
| R-08 | 0 | 0 | 0 | 0 | 0 |
| **Total** | **1,261** | **1,222** | **1,286** | **1,231** | **5,000** |

### First Floor: provisional proposal, 2,162 new copies

Proposed grouping uses the source collection metadata: 1,375 eligible `AIT-CS` rows and 787 `AIT-IS` rows. The one held `AIT-CS` row is not included. To make the count proposal concrete, distribute each group evenly across its designated existing racks and shelves:

- R-01 through R-04: `AIT-CS`, 1,375 copies.
- R-05 through R-08: `AIT-IS`, 787 copies.

| Rack | S-01 | S-02 | S-03 | S-04 | Rack total |
|---|---:|---:|---:|---:|---:|
| R-01 | 86 | 86 | 86 | 86 | 344 |
| R-02 | 86 | 86 | 86 | 86 | 344 |
| R-03 | 86 | 86 | 86 | 86 | 344 |
| R-04 | 86 | 86 | 86 | 85 | 343 |
| R-05 | 50 | 50 | 50 | 49 | 199 |
| R-06 | 49 | 49 | 49 | 49 | 196 |
| R-07 | 49 | 49 | 49 | 49 | 196 |
| R-08 | 49 | 49 | 49 | 49 | 196 |
| **Total** | **541** | **541** | **541** | **539** | **2,162** |

### Second Floor: provisional proposal, 8,407 new copies

The proposed rack groups keep related `ccode` values together and use only the existing eight racks and four shelves per rack:

- R-01 and R-02: `AIT-EC` + `AIT-EE` = 2,275.
- R-03 through R-05: `AIT-ME`, `AIT-CV`, `AIT-MT`, `AIT-AE`, `AIT-AU`, `AIT-CTM`, `AIT-MN` = 3,106.
- R-06 and R-07: `AIT-MA`, `AIT-CH`, `AIT-PH`, `AIT-BT`, `AIT-MS`, `AIT-GB` = 2,614.
- R-08: blank-code rows + `Book Bank` = 412.

| Rack | S-01 | S-02 | S-03 | S-04 | Rack total |
|---|---:|---:|---:|---:|---:|
| R-01 | 285 | 285 | 284 | 284 | 1,138 |
| R-02 | 285 | 284 | 284 | 284 | 1,137 |
| R-03 | 259 | 259 | 259 | 259 | 1,036 |
| R-04 | 259 | 259 | 259 | 258 | 1,035 |
| R-05 | 259 | 259 | 259 | 258 | 1,035 |
| R-06 | 327 | 327 | 327 | 326 | 1,307 |
| R-07 | 327 | 327 | 327 | 326 | 1,307 |
| R-08 | 103 | 103 | 103 | 103 | 412 |
| **Total** | **2,104** | **2,103** | **2,102** | **2,098** | **8,407** |

**Proposed total:** Ground 5,000 (unchanged) + First 2,162 + Second 8,407 = **15,569 physical copies**. One original row remains held for author review.

These are count-level allocation proposals, not actual existing locations or per-accession assignments. Physical shelf capacity has not been supplied or verified. The rack groupings need librarian review, especially because the UI's current First/Second Floor section names come from illustrative `libraryMockData.js` entries and are not an authoritative mapping from source `ccode` values.

## 5. Tables/files that a later approved implementation would affect

No schema migration appears necessary: existing `book_copies.library_location_id` and `library_locations` floor/rack/shelf fields can represent this plan. A later approved apply would likely:

- Insert 496 `books`, 10,569 `book_copies`, and the two missing `categories`; preserve source provenance and leave the 5,000 existing copies untouched.
- Register 64 upper-floor locations (8 racks x 4 shelves x 2 floors), taking `library_locations` from 33 to 97 if the existing rows remain unchanged.
- Assign each new copy to exactly one registered shelf. The current importer leaves copies unassigned; this must be handled in the approved transactional import/allocation workflow.
- Extend `app/utils/location_validation.py`, currently configured only for floor 0, and review the related location API schemas/routes.
- Replace or extend `scripts/allocate_simulated_shelf_locations.py`; it is designed for exactly 5,000 copies on Ground Floor and is not suitable for this expanded plan.
- Review `import_dataset.py`: its current `"Unknown"` author fallback is incompatible with the no-fabricated-metadata requirement.
- Validate API-backed location consumption in `src/student/IndoorNavigation.jsx` and the existing 2D/3D floor-map components without changing their geometry.

No changes to `migrations/005_add_copy_level_locations.sql` are indicated by the existing model/schema. Database tables that would later receive rows are `books`, `book_copies`, `categories`, and `library_locations`.

## 6. Risks and open validation items

1. **Capacity is unknown.** Proposed shelves range from 49 to 327 new copies. Those counts are not evidence that each shelf can physically hold that number; obtain rack/shelf capacity and librarian approval before assigning.
2. **The source has no physical locations.** No record identifies a floor, rack, or shelf. Proposed locations must be treated as new librarian-approved assignments.
3. **Upper floors are not registered in the backend.** The current API has 33 locations, all assigned locations are Ground Floor, and backend validation supports only floor 0. Frontend geometry for three floors does not establish backend inventory support.
4. **Map collection labels are illustrative.** Confirm the relationship between collection codes and displayed rack/section labels before loading inventory to avoid misleading labels.
5. **The stock importer does not complete location assignment.** It creates new copies with NULL `library_location_id`, creates new books at the unassigned location, and substitutes `"Unknown"` for missing author. It must not be run unchanged against the full register.
6. **Cross-floor route behavior needs approval/verification.** The floor layouts have per-floor stair/lift entry nodes; an end-to-end route from the building's Main Entrance to upper-floor collections is not established by the current database location records.

## Decision boundary

This report is the dry run only. No import, location assignment, MySQL write, ODS edit, application-code change, commit, or push was performed. Approval is required before designing/applying the import and actual per-accession location manifest.

## Post-approval implementation and verification

The user subsequently approved the simulated allocation implementation. The historical audit above remains unchanged; its proposed rack groupings and read-only decision boundary describe the pre-approval state, not the applied allocation.

- Added the unique `(floor_number, rack_number, shelf_number)` database constraint after confirming there were no duplicate coordinates.
- Imported 10,569 eligible copies and 496 new book records in one transaction. B12330 remains excluded pending author review.
- Current totals: 807 books, 15,569 physical copies, 20 categories, and 97 locations.
- Verified floor totals: Ground 5,000; First 2,162; Second 8,407. Every copy has one valid location; there are no duplicate accessions, unassigned copies, or orphaned location references.
- The Ground Floor assignment fingerprint remains `180b08f90c56e5de7991f3dc12960b79d40c7cc4ed544a0159ab70dfcca5f4ef`.
- All 32 shelves on each upper floor are populated by the deterministic simulated allocation: First Floor shelves contain 67–68 copies each; Second Floor shelves contain 262–263 copies each. Ground Floor assignments and shelf counts remain unchanged.
- The upper-floor counts are simulated shelf placements, not physically verified capacity or placement. The source ODS was not modified.
- A no-op rerun detected the complete import and created zero additional books or copies.
- Detailed per-shelf counts, source digest, and verification results are in [full_register_inventory_allocation.json](./full_register_inventory_allocation.json).
