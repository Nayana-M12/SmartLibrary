"""Read the Smart Library accession register from an ODS spreadsheet."""

from pathlib import Path
from zipfile import ZipFile
import xml.etree.ElementTree as ET


ODS_NS = {
    "office": "urn:oasis:names:tc:opendocument:xmlns:office:1.0",
    "table": "urn:oasis:names:tc:opendocument:xmlns:table:1.0",
    "text": "urn:oasis:names:tc:opendocument:xmlns:text:1.0",
}

DATASET_COLUMNS = (
    "Barcode Number",
    "Title",
    "Author",
    "Edition",
    "Year",
    "Publisher",
    "Place",
    "Pages",
    "ISBN",
    "Callnumber",
    "Item Type",
    "price",
    "ccode",
    "Subject",
)


def read_ods_records(path: Path) -> list[dict[str, str]]:
    """Return non-empty spreadsheet rows keyed by the original column names."""
    with ZipFile(path) as archive:
        content = ET.fromstring(archive.read("content.xml"))

    sheet = content.find(".//table:table", ODS_NS)
    if sheet is None:
        raise ValueError(f"No worksheet was found in {path}.")

    rows = sheet.findall("table:table-row", ODS_NS)
    if not rows:
        raise ValueError(f"The worksheet in {path} is empty.")

    header_values = _read_row(rows[0], len(DATASET_COLUMNS))
    if tuple(header_values) != DATASET_COLUMNS:
        raise ValueError(
            "Unexpected ODS columns. Expected: "
            + ", ".join(DATASET_COLUMNS)
            + f"; found: {', '.join(header_values)}"
        )

    records = []
    for row_number, row in enumerate(rows[1:], start=2):
        values = _read_row(row, len(DATASET_COLUMNS))
        if not any(values):
            continue
        record = dict(zip(DATASET_COLUMNS, values, strict=True))
        if not record["Barcode Number"]:
            raise ValueError(
                f"Missing barcode in the non-empty ODS row {row_number}."
            )
        if not record["Title"]:
            raise ValueError(
                f"Missing title in the non-empty ODS row {row_number}."
            )
        records.append(record)

    return records


def _read_row(row: ET.Element, column_count: int) -> list[str]:
    values: list[str] = []
    for cell in row.findall("table:table-cell", ODS_NS):
        remaining = column_count - len(values)
        if remaining <= 0:
            break
        repeated = int(
            cell.get(f"{{{ODS_NS['table']}}}number-columns-repeated", "1")
        )
        text = " ".join(
            "".join(paragraph.itertext()).strip()
            for paragraph in cell.findall(".//text:p", ODS_NS)
        ).strip()
        value = (
            cell.get(f"{{{ODS_NS['office']}}}value")
            or cell.get(f"{{{ODS_NS['office']}}}date-value")
            or text
        )
        values.extend([value] * min(repeated, remaining))

    values.extend([""] * (column_count - len(values)))
    return values
