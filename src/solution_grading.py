"""Vision-based olympiad solution review through a private Hugging Face ZeroGPU Space."""
from __future__ import annotations

import base64
import binascii
import json
import os
import re
import tempfile
from pathlib import Path


MAX_SOLUTION_IMAGE_BYTES = 4 * 1024 * 1024
IMAGE_DATA_URL_RE = re.compile(r"^data:(image/(?:png|jpeg|webp));base64,([A-Za-z0-9+/=]+)$")

VIDEO_HOSTS = {
    "youtube.com", "www.youtube.com", "m.youtube.com",
    "youtu.be", "vimeo.com", "www.vimeo.com", "player.vimeo.com",
}


def validate_video_url(value: str | None) -> str | None:
    """Allow only HTTPS YouTube/Vimeo links; uploads require object storage separately."""
    if value is None or not str(value).strip():
        return None
    from urllib.parse import urlparse

    raw = str(value).strip()
    if len(raw) > 800:
        raise ValueError("Video link must be 800 characters or fewer.")
    parsed = urlparse(raw)
    if parsed.scheme != "https" or parsed.hostname not in VIDEO_HOSTS:
        raise ValueError("Use an HTTPS YouTube or Vimeo link.")
    if parsed.username or parsed.password:
        raise ValueError("Video links cannot contain account credentials.")
    if not parsed.path or parsed.path == "/":
        raise ValueError("Enter a link to a specific video.")
    return raw


def decode_solution_image(data_url: str | None) -> tuple[bytes, str, str] | None:
    """Decode a restricted image data URL. Images are passed through, never persisted."""
    if data_url is None or not str(data_url).strip():
        return None
    match = IMAGE_DATA_URL_RE.fullmatch(str(data_url).strip())
    if not match:
        raise ValueError("Upload a PNG, JPEG, or WEBP image.")
    mime_type, encoded = match.groups()
    try:
        image_bytes = base64.b64decode(encoded, validate=True)
    except (binascii.Error, ValueError) as error:
        raise ValueError("The uploaded image could not be read.") from error
    if not image_bytes or len(image_bytes) > MAX_SOLUTION_IMAGE_BYTES:
        raise ValueError("Images must be smaller than 4 MB.")
    try:
        from io import BytesIO
        from PIL import Image

        with Image.open(BytesIO(image_bytes)) as image:
            if image.format not in {"PNG", "JPEG", "WEBP"}:
                raise ValueError("Upload a PNG, JPEG, or WEBP image.")
            if image.width > 4096 or image.height > 4096 or image.width * image.height > 12_000_000:
                raise ValueError("Image dimensions must be 4096 × 4096 or smaller.")
            image.verify()
    except ValueError:
        raise
    except Exception as error:
        raise ValueError("The uploaded image is invalid or corrupted.") from error
    suffix = {"image/png": ".png", "image/jpeg": ".jpg", "image/webp": ".webp"}[mime_type]
    return image_bytes, mime_type, suffix


def validate_grade_payload(data: object) -> dict:
    """Defensively validate and bound model output before it is stored or displayed."""
    if not isinstance(data, dict):
        raise ValueError("The AI reviewer returned an invalid result.")
    score = data.get("score")
    if isinstance(score, bool) or not isinstance(score, int) or not 0 <= score <= 100:
        raise ValueError("The AI reviewer returned an invalid score.")
    confidence = data.get("confidence")
    if confidence not in {"low", "medium", "high"}:
        raise ValueError("The AI reviewer returned an invalid confidence level.")
    steps = data.get("steps")
    if not isinstance(steps, list) or len(steps) > 40:
        raise ValueError("The AI reviewer returned invalid step feedback.")
    clean_steps = []
    for index, step in enumerate(steps, start=1):
        if not isinstance(step, dict):
            continue
        verdict = step.get("verdict")
        credit = step.get("credit_percent")
        number = step.get("step_number", index)
        if verdict not in {"correct", "partially_correct", "incorrect", "unclear"}:
            continue
        if isinstance(credit, bool) or not isinstance(credit, int):
            credit = 0
        if not isinstance(number, int) or isinstance(number, bool):
            number = index
        clean_steps.append({
            "step_number": max(1, min(number, 40)),
            "verdict": verdict,
            "credit_percent": max(0, min(100, credit)),
            "feedback": str(step.get("feedback", ""))[:1200],
        })

    def clean_strings(field: str, maximum: int = 8) -> list[str]:
        value = data.get(field, [])
        if not isinstance(value, list):
            return []
        return [str(item).strip()[:500] for item in value[:maximum] if str(item).strip()]

    return {
        "score": score,
        "confidence": confidence,
        "summary": str(data.get("summary", ""))[:1600],
        "steps": clean_steps,
        "strengths": clean_strings("strengths"),
        "improvements": clean_strings("improvements"),
        "next_hint": str(data.get("next_hint", ""))[:800],
        "needs_human_review": bool(data.get("needs_human_review", confidence == "low")),
    }


def _parse_space_result(result: object) -> dict:
    if isinstance(result, dict):
        return validate_grade_payload(result)
    if isinstance(result, str):
        text = result.strip()
        fence = chr(96) * 3
        if text.startswith(fence):
            text = re.sub(r"^" + re.escape(fence) + r"(?:json)?\s*|\s*" + re.escape(fence) + r"$", "", text, flags=re.IGNORECASE)
        start, end = text.find("{"), text.rfind("}")
        if start >= 0 and end > start:
            return validate_grade_payload(json.loads(text[start : end + 1]))
    raise ValueError("The vision model did not return structured feedback.")


def grade_solution_with_ai(
    *,
    problem_text: str,
    student_solution: str,
    reference_solution: str = "",
    final_answer: str = "",
    domain: str = "Mathematics",
    image_bytes: bytes | None = None,
    image_mime_type: str = "image/png",
    image_suffix: str = ".png",
) -> dict | None:
    """Call the configured private ZeroGPU Space; return None when not configured."""
    token = os.getenv("HF_TOKEN", "").strip()
    space_id = os.getenv("HF_SPACE_ID", "").strip()
    if not token or not space_id:
        return None
    if not re.fullmatch(r"[A-Za-z0-9_.-]{2,80}/[A-Za-z0-9_.-]{2,80}", space_id):
        raise RuntimeError("HF_SPACE_ID must use the username/space-name format.")

    temp_path: str | None = None
    try:
        from gradio_client import Client, handle_file

        image_input = None
        if image_bytes is not None:
            with tempfile.NamedTemporaryFile(
                prefix="oi-solution-",
                suffix=image_suffix,
                delete=False,
            ) as temp_file:
                temp_file.write(image_bytes)
                temp_path = temp_file.name
            image_input = handle_file(temp_path)

        client = Client(space_id, token=token, verbose=False)
        result = client.predict(
            image_input,
            problem_text[:9000],
            student_solution[:20000],
            reference_solution[:9000],
            final_answer[:1000],
            domain[:80],
            api_name="/review",
        )
        return _parse_space_result(result)
    except Exception as error:
        if isinstance(error, RuntimeError) and str(error).startswith("The vision model"):
            raise
        print("[OI ZeroGPU] Solution review unavailable:", type(error).__name__)
        raise RuntimeError(
            "The free AI review service is busy or its shared daily GPU allowance is exhausted. "
            "Your submission is saved; try again after the quota resets."
        ) from error
    finally:
        if temp_path:
            try:
                Path(temp_path).unlink(missing_ok=True)
            except OSError:
                pass
