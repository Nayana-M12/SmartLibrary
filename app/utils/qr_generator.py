import os
from io import BytesIO
from urllib.parse import quote, urlsplit

import qrcode


def build_location_page_url(location_id: str) -> str:
    """Build the frontend URL for a physical library location."""
    frontend_base_url = os.getenv("FRONTEND_BASE_URL", "").strip()
    try:
        parsed_url = urlsplit(frontend_base_url)
    except ValueError as error:
        raise ValueError(
            "FRONTEND_BASE_URL must be a valid HTTP or HTTPS frontend URL."
        ) from error

    if (
        parsed_url.scheme not in {"http", "https"}
        or not parsed_url.netloc
        or parsed_url.query
        or parsed_url.fragment
    ):
        raise ValueError(
            "FRONTEND_BASE_URL must be configured as an HTTP or HTTPS "
            "frontend base URL."
        )

    return (
        f"{frontend_base_url.rstrip('/')}/locations/"
        f"{quote(location_id, safe='')}"
    )


def generate_qr_code(location_url: str) -> bytes:
    """Generate a QR code PNG for a location URL."""
    qr_image = qrcode.make(location_url)
    image_buffer = BytesIO()
    qr_image.save(image_buffer, format="PNG")
    return image_buffer.getvalue()
