"""Validation and normalization for registered physical library locations."""

import re


LOCATION_LAYOUT = {
    0: {
        "floor_name": "Ground Floor",
        "racks": frozenset(range(1, 9)),
        "shelves": frozenset(range(1, 5)),
    },
    1: {
        "floor_name": "First Floor",
        "racks": frozenset(range(1, 9)),
        "shelves": frozenset(range(1, 5)),
    },
    2: {
        "floor_name": "Second Floor",
        "racks": frozenset(range(1, 9)),
        "shelves": frozenset(range(1, 5)),
    },
}
SUPPORTED_FLOOR_NUMBERS = frozenset(LOCATION_LAYOUT)
_RACK_PATTERN = re.compile(r"^R-?(\d{1,2})$", re.IGNORECASE)
_SHELF_PATTERN = re.compile(r"^S-?0?([1-4])$", re.IGNORECASE)


def normalize_rack_number(value: str) -> str:
    match = _RACK_PATTERN.fullmatch(value.strip())
    if not match:
        raise ValueError("Rack must use the configured R-01 format.")
    number = int(match.group(1))
    if not any(number in layout["racks"] for layout in LOCATION_LAYOUT.values()):
        raise ValueError("Configured racks are R-01 through R-08.")
    return f"R-{number:02d}"


def normalize_shelf_number(value: str) -> str:
    match = _SHELF_PATTERN.fullmatch(value.strip())
    number = int(match.group(1)) if match else None
    if number is None or not any(
        number in layout["shelves"] for layout in LOCATION_LAYOUT.values()
    ):
        raise ValueError("Shelf must be one of S-01, S-02, S-03, or S-04.")
    return f"S-{number:02d}"


def validate_floor_number(value: int) -> int:
    if value not in SUPPORTED_FLOOR_NUMBERS:
        available = ", ".join(
            f"{number} ({layout['floor_name']})"
            for number, layout in LOCATION_LAYOUT.items()
        )
        raise ValueError(f"Only configured floors are available: {available}.")
    return value


def validate_location_values(
    floor_number: int,
    rack_number: str,
    shelf_number: str,
) -> tuple[int, str, str]:
    """Validate configured floor/rack/shelf syntax without assigning a location."""
    if rack_number.strip().casefold() == "unassigned" and shelf_number.strip().casefold() == "unassigned":
        return validate_floor_number(floor_number), "Unassigned", "Unassigned"
    return (
        validate_floor_number(floor_number),
        normalize_rack_number(rack_number),
        normalize_shelf_number(shelf_number),
    )
