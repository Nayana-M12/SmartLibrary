"""Balanced, deterministic copy placement for Ground Floor shelves."""

from __future__ import annotations

from collections import Counter, defaultdict
from typing import Protocol, Sequence

from app.models.library_location import LibraryLocation
from app.utils.location_validation import validate_location_values


class GroundFloorCopy(Protocol):
    id: int
    book_id: int
    accession_number: str


def plan_ground_floor_assignments(
    copies: Sequence[GroundFloorCopy],
    locations: Sequence[LibraryLocation],
) -> dict[int, int]:
    if not copies:
        raise ValueError("Ground Floor has no physical copies to allocate.")

    expected_coordinates = {
        (f"R-{rack:02d}", f"S-{shelf:02d}")
        for rack in range(1, 9)
        for shelf in range(1, 5)
    }
    location_by_coordinate: dict[tuple[str, str], LibraryLocation] = {}
    for location in locations:
        validate_location_values(
            location.floor_number,
            location.rack_number,
            location.shelf_number,
        )
        coordinate = (location.rack_number, location.shelf_number)
        if location.floor_number != 0 or coordinate in location_by_coordinate:
            raise ValueError(
                "Ground Floor allocation requires unique Ground Floor locations."
            )
        location_by_coordinate[coordinate] = location

    if set(location_by_coordinate) != expected_coordinates:
        raise ValueError(
            "Ground Floor must have exactly the R-01–R-08 / S-01–S-04 shelves."
        )

    copy_by_id: dict[int, GroundFloorCopy] = {}
    copies_by_book: dict[int, list[GroundFloorCopy]] = defaultdict(list)
    accessions: set[str] = set()
    for copy in copies:
        if copy.id is None or copy.book_id is None:
            raise ValueError("Every physical copy must retain its copy and book IDs.")
        accession = copy.accession_number.strip().casefold()
        if not accession or accession in accessions or copy.id in copy_by_id:
            raise ValueError("Ground Floor copies contain a blank or duplicate identity.")
        accessions.add(accession)
        copy_by_id[copy.id] = copy
        copies_by_book[copy.book_id].append(copy)

    rack_base, rack_remainder = divmod(len(copies), 8)
    shelf_targets: dict[int, int] = {}
    for rack_index, rack_number in enumerate(range(1, 9)):
        rack_total = rack_base + (rack_index < rack_remainder)
        shelf_base, shelf_remainder = divmod(rack_total, 4)
        for shelf_index in range(1, 5):
            coordinate = (f"R-{rack_number:02d}", f"S-{shelf_index:02d}")
            location = location_by_coordinate[coordinate]
            shelf_targets[location.id] = shelf_base + (
                shelf_index <= shelf_remainder
            )
    if sum(shelf_targets.values()) != len(copies):
        raise ValueError("Shelf targets do not reconcile with the copy count.")

    assignments: dict[int, int] = {}
    shelf_counts: Counter[int] = Counter()
    book_groups = sorted(
        copies_by_book.items(),
        key=lambda item: (-len(item[1]), item[0]),
    )
    ordered_locations = sorted(
        location_by_coordinate.values(),
        key=lambda location: (location.rack_number, location.shelf_number),
    )

    for _book_id, book_copies in book_groups:
        ordered_copies = sorted(
            book_copies,
            key=lambda copy: (
                copy.accession_number.strip().casefold(),
                copy.id,
            ),
        )
        next_copy = 0
        while next_copy < len(ordered_copies):
            available = [
                location
                for location in ordered_locations
                if shelf_counts[location.id] < shelf_targets[location.id]
            ]
            if not available:
                raise ValueError("Ground Floor shelf targets were exceeded.")
            location = min(
                available,
                key=lambda candidate: (
                    shelf_counts[candidate.id],
                    candidate.rack_number,
                    candidate.shelf_number,
                ),
            )
            open_slots = shelf_targets[location.id] - shelf_counts[location.id]
            chunk = ordered_copies[next_copy : next_copy + open_slots]
            for copy in chunk:
                assignments[copy.id] = location.id
            shelf_counts[location.id] += len(chunk)
            next_copy += len(chunk)

    if set(assignments) != set(copy_by_id):
        raise ValueError("Not every Ground Floor copy received one shelf.")
    if any(shelf_counts[location_id] != target for location_id, target in shelf_targets.items()):
        raise ValueError("The Ground Floor shelf distribution is not balanced.")
    return assignments
