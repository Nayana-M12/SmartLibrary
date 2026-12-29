"""Tests for balanced Ground Floor assignment planning."""

import unittest
from dataclasses import dataclass

from app.models.library_location import LibraryLocation
from app.utils.ground_floor_allocation import plan_ground_floor_assignments


@dataclass(frozen=True)
class CopyRef:
    id: int
    book_id: int
    accession_number: str


def ground_locations() -> list[LibraryLocation]:
    locations = []
    location_id = 1
    for rack_number in range(1, 9):
        for shelf_number in range(1, 5):
            locations.append(
                LibraryLocation(
                    id=location_id,
                    location_id=f"G-R-{rack_number:02d}-S-{shelf_number:02d}",
                    floor_number=0,
                    rack_number=f"R-{rack_number:02d}",
                    shelf_number=f"S-{shelf_number:02d}",
                )
            )
            location_id += 1
    return locations


class GroundFloorAllocationTests(unittest.TestCase):
    def test_plans_5000_copies_evenly_across_all_racks_and_shelves(self):
        copies = [
            CopyRef(
                id=copy_id,
                book_id=copy_id // 20,
                accession_number=f"ACC-{copy_id:05d}",
            )
            for copy_id in range(5000)
        ]
        locations = ground_locations()

        assignments = plan_ground_floor_assignments(copies, locations)

        counts = {location.id: 0 for location in locations}
        rack_counts = {f"R-{rack:02d}": 0 for rack in range(1, 9)}
        location_by_id = {location.id: location for location in locations}
        for location_id in assignments.values():
            counts[location_id] += 1
            rack_counts[location_by_id[location_id].rack_number] += 1
        self.assertEqual(len(assignments), 5000)
        self.assertEqual(set(counts.values()), {156, 157})
        self.assertEqual(set(rack_counts.values()), {625})

    def test_rejects_missing_or_invalid_shelf_layout(self):
        with self.assertRaises(ValueError):
            plan_ground_floor_assignments(
                [CopyRef(1, 1, "ACC-1")],
                ground_locations()[:-1],
            )

    def test_rejects_duplicate_accessions_before_assignment(self):
        copies = [
            CopyRef(1, 1, "ACC-1"),
            CopyRef(2, 2, " acc-1 "),
        ]
        with self.assertRaises(ValueError):
            plan_ground_floor_assignments(copies, ground_locations())


if __name__ == "__main__":
    unittest.main()
