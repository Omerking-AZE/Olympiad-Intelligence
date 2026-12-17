"""On-demand retrieval of MathNet v0 figures for stateless API hosts.

The host keeps only an ephemeral cache under IMAGE_DIR. The source dataset remains
the authority; no image bytes are written to Turso or an external object store.
"""
from __future__ import annotations

import io
import json
import re
import threading
from functools import lru_cache
from pathlib import Path
from urllib.error import HTTPError, URLError
from urllib.parse import urlencode, urlparse
from urllib.request import Request, urlopen

from PIL import Image

DATASET_ID = "ShadenA/MathNet"
DATASET_CONFIG = "all"
DATASET_SPLIT = "train"
DATASET_VIEWER = "https://datasets-server.huggingface.co/filter"
MAX_SOURCE_BYTES = 8 * 1024 * 1024
MAX_PIXELS = 16_000_000
_ALLOWED_IMAGE_HOSTS = {"datasets-server.huggingface.co"}
_IMAGE_NAME = re.compile(r"^([A-Za-z0-9_-]{1,80})_([1-9]|1[0-5])\.png$")
_LOCK = threading.RLock()


def _is_allowed_image_host(host: str | None) -> bool:
    value = str(host or "").lower()
    return (
        value == "huggingface.co" or value.endswith(".huggingface.co")
        or value == "hf.co" or value.endswith(".hf.co")
    )


@lru_cache(maxsize=512)
def _dataset_image_sources(dataset_id: str) -> tuple[str, ...]:
    """Resolve the ordered images array for one stable four-character row id."""
    query = urlencode({
        "dataset": DATASET_ID,
        "config": DATASET_CONFIG,
        "split": DATASET_SPLIT,
        "where": f'"id"=\'{dataset_id}\'',
        "offset": "0",
        "length": "1",
    })
    request = Request(
        f"{DATASET_VIEWER}?{query}",
        headers={
            "Accept": "application/json",
            "User-Agent": "OlympiadIntelligence/1.0",
        },
    )
    with urlopen(request, timeout=12) as response:
        payload = json.loads(response.read(2 * 1024 * 1024 + 1))
    rows = payload.get("rows") if isinstance(payload, dict) else None
    if not isinstance(rows, list) or not rows:
        raise ValueError("MathNet row was not returned.")
    row = rows[0].get("row") if isinstance(rows[0], dict) else None
    images = row.get("images") if isinstance(row, dict) else None
    if not isinstance(images, list):
        raise ValueError("MathNet image list is unavailable.")
    sources: list[str] = []
    for image in images[:15]:
        source = image.get("src") if isinstance(image, dict) else None
        if not isinstance(source, str):
            sources.append("")
            continue
        parsed = urlparse(source)
        if parsed.scheme != "https" or not _is_allowed_image_host(parsed.hostname):
            sources.append("")
            continue
        sources.append(source)
    return tuple(sources)


def restore_mathnet_image(filename: str, image_dir: Path | str) -> bytes | None:
    """Fetch a missing MathNet figure by its imported <id>_<index>.png cache name.

    Returns validated PNG bytes, or None when the name/source/image is unavailable.
    The filename never controls a remote URL or local path outside image_dir.
    """
    match = _IMAGE_NAME.fullmatch(str(filename or ""))
    if not match:
        return None
    dataset_id, image_index = match.group(1), int(match.group(2)) - 1
    directory = Path(image_dir).resolve()
    target = (directory / filename).resolve()
    if target.parent != directory:
        return None

    with _LOCK:
        try:
            if target.is_file():
                content = target.read_bytes()
                if content:
                    return content
            sources = _dataset_image_sources(dataset_id)
            if image_index >= len(sources) or not sources[image_index]:
                return None
            source = sources[image_index]
            parsed = urlparse(source)
            if parsed.scheme != "https" or not _is_allowed_image_host(parsed.hostname):
                return None
            request = Request(source, headers={"User-Agent": "OlympiadIntelligence/1.0"})
            with urlopen(request, timeout=15) as response:
                final_url = response.geturl() if hasattr(response, "geturl") else source
                final = urlparse(final_url)
                if final.scheme != "https" or not _is_allowed_image_host(final.hostname):
                    return None
                raw = response.read(MAX_SOURCE_BYTES + 1)
            if not raw or len(raw) > MAX_SOURCE_BYTES:
                return None

            with Image.open(io.BytesIO(raw)) as image:
                if image.width * image.height > MAX_PIXELS:
                    return None
                image.load()
                output = io.BytesIO()
                image.convert("RGB").save(output, format="PNG", optimize=True)
                content = output.getvalue()
            if not content or len(content) > MAX_SOURCE_BYTES:
                return None

            directory.mkdir(parents=True, exist_ok=True)
            temporary = target.with_suffix(".png.tmp")
            temporary.write_bytes(content)
            temporary.replace(target)
            return content
        except (HTTPError, URLError, TimeoutError, OSError, ValueError, TypeError, KeyError, json.JSONDecodeError):
            return None
