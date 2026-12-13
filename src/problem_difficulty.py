"""Deterministic initial problem-difficulty priors for Olympiad Intelligence.

The score is on OI's 1-99 problem scale, comparable with student skill ratings.
It is an estimate, not an official AoPS rating or a substitute for empirical
calibration from many student attempts.
"""
from __future__ import annotations

import hashlib
import json
import math
import re

DIFFICULTY_RATING_VERSION = 1
MIN_PROBLEM_RATING = 15.0
MAX_PROBLEM_RATING = 98.0


def _clean(value):
    if value is None:
        return ""
    return str(value).strip()


def _log_score(value, saturation):
    """Map a non-negative count to a smooth 0-100 saturation score."""
    value = max(0, int(value or 0))
    return 100.0 * min(1.0, math.log1p(value) / math.log1p(saturation))


def _as_topics(value):
    if value is None:
        return []
    if isinstance(value, str):
        try:
            decoded = json.loads(value)
            if isinstance(decoded, list):
                value = decoded
            else:
                value = [value]
        except (TypeError, json.JSONDecodeError):
            value = [value]
    if not isinstance(value, (list, tuple, set)):
        value = [value]
    return [str(item).strip() for item in value if item]


def _competition_anchor(competition, country="", source_booklet="", booklet_source=""):
    """Approximate contest-level anchors using public contest difficulty tiers.

    MathNet v0 stores contest names and booklet sources, but not a consistent
    per-problem position. The anchor is therefore a contest prior, not a claimed
    AoPS rating for the individual problem.
    """
    name = " ".join(
        _clean(part)
        for part in (competition, country, source_booklet, booklet_source)
        if _clean(part)
    ).lower()
    compact = re.sub(r"[^a-z0-9]+", " ", name)

    if (
        "shortlist" in compact
        or "team selection" in compact
        or re.search(r"\b(?:tst|tstst)\b", compact)
    ):
        return 90.0

    if (
        re.search(r"\bimo\b", compact)
        or "international mathematical olympiad" in compact
    ):
        return 81.0

    if "usamo" in compact or "usa mathematical olympiad" in compact:
        return 79.0

    if any(term in compact for term in (
        "apmo", "asian pacific mathematical olympiad",
        "egmo", "european girls mathematical olympiad",
        "romanian master of mathematics", "rmm",
        "balkan mathematical olympiad", "iberian american",
        "middle european mathematical olympiad",
    )):
        return 76.0

    if re.search(r"\baime\b", compact):
        return 67.0
    if re.search(r"\bamc\s*12\b", compact):
        return 59.0
    if re.search(r"\bamc\s*10\b", compact):
        return 55.0
    if re.search(r"\bamc\s*8\b", compact):
        return 46.0

    if "kangaroo" in compact or "junior" in compact or "primary" in compact:
        return 42.0

    if "national" in compact and "olympiad" in compact:
        return 68.0
    if "olympiad" in compact:
        return 62.0
    if "mathematical competition" in compact or "math challenge" in compact:
        return 52.0
    return 56.0


def _format_prior(problem_type):
    kind = _clean(problem_type).lower().replace("_", " ")
    if "multiple choice" in kind or kind == "mcq":
        return 34.0
    if "proof only" in kind or kind == "proof":
        return 80.0
    if "proof" in kind and "answer" in kind:
        return 70.0
    if "answer only" in kind or "final answer" in kind:
        return 43.0
    return 53.0


def _domain_prior(domain, topics):
    value = " ".join([_clean(domain), *topics]).lower()
    if "combinatorics" in value or "discrete" in value:
        return 63.0
    if "number theory" in value:
        return 61.0
    if "geometry" in value:
        return 59.0
    if "algebra" in value:
        return 56.0
    if "calculus" in value:
        return 57.0
    if "statistics" in value or "probability" in value:
        return 51.0
    return 54.0


def _statement_complexity(problem_text):
    text = _clean(problem_text)
    if not text:
        return 50.0

    words = len(re.findall(r"\b[\w]+\b", text, flags=re.UNICODE))
    math_tokens = len(re.findall(
        r"\\[A-Za-z]+|[=<>≤≥≠∑∫√]|\$",
        text,
    ))
    constraint_terms = len(re.findall(
        r"\b(?:positive integer|pairwise distinct|for all|exists|divisible|"
        r"integer|prime|real number|nonnegative|at least|at most|"
        r"necessary and sufficient|if and only if)\b",
        text,
        flags=re.IGNORECASE,
    ))
    return (
        0.55 * _log_score(words, 220)
        + 0.25 * _log_score(math_tokens, 20)
        + 0.20 * _log_score(constraint_terms, 8)
    )


def _solution_complexity(solution_text):
    text = _clean(solution_text)
    # Missing solutions are neutral, not evidence that a problem is easy.
    if not text:
        return 50.0

    words = len(re.findall(r"\b[\w]+\b", text, flags=re.UNICODE))
    equations = len(re.findall(
        r"\\begin\{(?:align|equation|gather)|\\\[|\\\(|\$|=|"
        r"\\(?:frac|sum|prod|int|sqrt|cdot|times|equiv|implies|iff|leq|geq|notin)|[∑∫≤≥≠]",
        text,
        flags=re.IGNORECASE,
    ))

    reasoning_patterns = (
        r"\btherefore\b", r"\bhence\b", r"\bthus\b",
        r"\bit follows\b", r"\bconsequently\b",
        r"\bwe conclude\b", r"\bobserve that\b",
        r"\bnotice that\b", r"\bwhich implies\b",
    )
    proof_patterns = (
        r"\bproof\b", r"\bprove\b", r"\bshow that\b",
        r"\bsuppose\b", r"\bassume\b", r"\bcontradiction\b",
        r"\binduction\b", r"\blemma\b",
    )
    case_patterns = (
        r"\bcase\s+(?:\d+|[a-z])\b",
        r"\botherwise\b", r"\bsplit into\b",
        r"\bdepending on\b", r"\bconsider separately\b",
    )
    reasoning = sum(len(re.findall(p, text, re.IGNORECASE)) for p in reasoning_patterns)
    proof = sum(len(re.findall(p, text, re.IGNORECASE)) for p in proof_patterns)
    cases = sum(len(re.findall(p, text, re.IGNORECASE)) for p in case_patterns)
    paragraphs = len([part for part in re.split(r"\n\s*\n", text) if part.strip()])
    numbered_steps = len(re.findall(
        r"(?m)^\s*(?:\d+[.)]|step\s+\d+|[a-z][.)])",
        text,
        flags=re.IGNORECASE,
    ))
    steps = max(paragraphs, numbered_steps)

    return (
        0.17 * _log_score(words, 900)
        + 0.17 * _log_score(equations, 22)
        + 0.19 * _log_score(reasoning, 10)
        + 0.17 * _log_score(proof, 7)
        + 0.14 * _log_score(cases, 6)
        + 0.16 * _log_score(steps, 12)
    )


def estimate_problem_difficulty(
    problem_id,
    competition=None,
    country=None,
    domain=None,
    problem_type=None,
    problem_text=None,
    solution_text=None,
    topics=None,
    source_booklet=None,
    booklet_source=None,
):
    """Return a deterministic, continuous 1-99 OI difficulty prior."""
    topic_list = _as_topics(topics)
    contest = _competition_anchor(
        competition, country, source_booklet, booklet_source
    )
    solution = _solution_complexity(solution_text)
    statement = _statement_complexity(problem_text)
    domain_score = _domain_prior(domain, topic_list)
    format_score = _format_prior(problem_type)

    raw = (
        0.56 * contest
        + 0.24 * solution
        + 0.11 * statement
        + 0.05 * domain_score
        + 0.04 * format_score
    )

    # A tiny stable tie-breaker avoids identical rounded scores when metadata
    # and reference-solution structure happen to be identical.
    key = _clean(problem_id) or _clean(problem_text)
    digest = hashlib.sha256(key.encode("utf-8")).hexdigest()
    tie_breaker = (int(digest[:8], 16) / 0xFFFFFFFF - 0.5) * 0.7

    return round(
        min(MAX_PROBLEM_RATING, max(MIN_PROBLEM_RATING, raw + tie_breaker)),
        1,
    )
