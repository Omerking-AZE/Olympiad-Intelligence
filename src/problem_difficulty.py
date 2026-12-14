"""Initial 0.0-100.0 difficulty estimates for Olympiad Intelligence.

AoPS publicly documents the Alcumus student/problem rating model, but individual
internal Alcumus problem scores are not exposed as a public contest database.
Therefore an AoPS match is stored as a reference, not mislabeled as a copied
AoPS numeric rating. Scores are calibrated against comparable contest peers.
"""
from __future__ import annotations

import hashlib
import json
import math
import re
import statistics

MIN_PROBLEM_RATING = 0.0
MAX_PROBLEM_RATING = 100.0
DIFFICULTY_RATING_VERSION = 3


def clean(value):
    if value is None:
        return ""
    return str(value).strip()


def parse_year(competition, explicit_year=None):
    if explicit_year not in (None, ""):
        try:
            year = int(explicit_year)
            if 1900 <= year <= 2100:
                return year
        except (TypeError, ValueError):
            pass
    matches = re.findall(r"\b(?:19|20)\d{2}\b", clean(competition))
    return int(matches[-1]) if matches else None


def parse_problem_number(value):
    if value in (None, ""):
        return None
    text = clean(value)
    match = re.search(r"(?:problem|question|no\.?|p)\s*[-#:]?\s*(\d+)\b", text, re.I)
    if match:
        return int(match.group(1))
    if re.fullmatch(r"\d+", text):
        number = int(text)
        return number if 1 <= number <= 100 else None
    return None


def _normalized_contest_text(*values):
    text = " ".join(clean(value) for value in values if clean(value)).lower()
    # Normalize common Portuguese accents for level matching.
    text = (
        text.replace("á", "a").replace("à", "a").replace("ã", "a")
        .replace("â", "a").replace("é", "e").replace("ê", "e")
        .replace("í", "i").replace("ó", "o").replace("õ", "o")
        .replace("ô", "o").replace("ú", "u").replace("ç", "c")
    )
    return re.sub(r"[^a-z0-9]+", " ", text).strip()


def competition_family(competition, country="", source_booklet="", booklet_source="", section=""):
    """Classify named contests from most specific to broadest families.

    Generic team-selection labels are deliberately NOT treated as IMO TSTs.
    """
    text = _normalized_contest_text(competition, country, source_booklet, booklet_source, section)
    has_selection = any(term in text for term in (
        "team selection", "selection test", "selection tests",
        "selection contest", "selection camp", "training camp",
    ))

    # Junior Balkan events must be checked before generic Balkan/IMO rules.
    if "junior balkan" in text or re.search(r"\bjbmo\b", text):
        if any(term in text for term in ("shortlist", "selection test", "selection tests")):
            return "jbmo_selection"
        return "jbmo"

    # Baltic Way is a separate proof-based international team contest.
    if "baltic way" in text:
        if "shortlist" in text or "short listed" in text:
            return "baltic_way_shortlist"
        return "baltic_way"

    # HMMT formats have materially different difficulty profiles.
    is_hmmt = "harvard mit" in text or re.search(r"\bhmmt\b", text)
    if is_hmmt:
        if "subject test" in text or "subject round" in text:
            return "hmmt_subject"
        if "team round" in text or "team event" in text:
            return "hmmt_team"
        if "general test" in text or "general round" in text:
            return "hmmt_general"
        if "guts round" in text or re.search(r"\bguts\b", text):
            return "hmmt_guts"
        return "hmmt"

    # OBM has distinct school/university levels; only infer one when named.
    is_obm = (
        "brazilian mathematical olympiad" in text
        or "brazilian math olympiad" in text
        or "olimpiada brasileira de matematica" in text
        or re.search(r"\bobm\b", text)
    )
    if is_obm:
        if re.search(r"\bnivel\s*1\b", text):
            return "obm_level1"
        if re.search(r"\bnivel\s*2\b", text):
            return "obm_level2"
        if re.search(r"\bnivel\s*3\b", text):
            return "obm_level3"
        if "universitario" in text or "university level" in text:
            return "obm_university"
        return "obm"

    # Country-specific team-selection contests are not generic IMO shortlist.
    if ("china" in text or "chinese" in text) and has_selection and (
        "team" in text or "imo" in text
    ):
        return "china_team_selection"
    if re.search(r"\bimo\b", text) and has_selection:
        return "imo_team_selection"
    if re.search(r"\btstst\b", text):
        return "imo_shortlist"
    if re.search(r"\bimo\b.*\btst\b", text):
        return "imo_team_selection"
    if re.search(r"\bimo\b", text) and "shortlist" in text:
        return "imo_shortlist"
    if has_selection:
        return "team_selection"

    if "international mathematical olympiad" in text or re.search(r"\bimo\b", text):
        return "imo"
    if "usamo" in text or "usa mathematical olympiad" in text:
        return "usamo"
    if "apmo" in text or "asian pacific mathematical olympiad" in text:
        return "apmo"
    if "egmo" in text or "european girls mathematical olympiad" in text:
        return "egmo"
    if "romanian master" in text or re.search(r"\brmm\b", text):
        return "rmm"
    if "balkan mathematical olympiad" in text or re.search(r"\bbmo\b", text):
        return "bmo"
    if "canadian mathematical olympiad" in text or re.search(r"\bcmo\b", text):
        return "cmo"
    if "iranian mathematical olympiad" in text or "iranian national olympiad" in text:
        if any(term in text for term in ("final round", "selection camp", "team camp")):
            return "iranian_olympiad_selection"
        return "iranian_olympiad"
    if "mongolian mathematical olympiad" in text or "mongolian math olympiad" in text:
        if any(term in text for term in ("team selection", "national team", "selection camp")):
            return "mongolian_team_selection"
        return "mongolian_olympiad"
    if "japan mathematical olympiad" in text or "japanese mathematical olympiad" in text:
        if any(term in text for term in ("selection camp", "representative training")):
            return "jmo_camp"
        if "final" in text or "hon-sen" in text:
            return "jmo_final"
        if "preliminary" in text or "qualifying" in text or "yo-sen" in text:
            return "jmo_preliminary"
        return "jmo"
    if "belarusian mathematical olympiad" in text:
        return "belarusian_olympiad"
    if "estonian mathematical olympiad" in text:
        return "estonian_olympiad"
    if "estonian math competitions" in text or "estonian mathematics competition" in text:
        return "estonian_competition"
    if "bulgarian mathematical competition" in text or "bulgarian mathematical competitions" in text:
        return "bulgarian_competition"
    if "saudi arabian mathematical competition" in text or "saudi arabian mathematical competitions" in text:
        return "saudi_competition"
    if "kangaroo" in text:
        return "kangaroo"
    if "amc 12" in text or "amc12" in text:
        return "amc12"
    if "amc 10" in text or "amc10" in text:
        return "amc10"
    if "amc 8" in text or "amc8" in text:
        return "amc8"
    if "aime" in text or "american invitational mathematics examination" in text:
        return "aime"
    if "national" in text and "olympiad" in text:
        return "national_olympiad"
    if "olympiad" in text:
        return "other_olympiad"
    if "mathematical competition" in text or "math challenge" in text:
        return "math_competition"
    return "unknown"


def contest_level_prior(family):
    """Evidence-informed contest baseline on the OI 0-100 scale."""
    return {
        "imo_shortlist": 86.0,
        "imo_team_selection": 83.0,
        "china_team_selection": 84.0,
        "mongolian_team_selection": 78.0,
        "team_selection": 65.0,
        "imo": 70.0,
        "usamo": 69.0,
        "apmo": 67.0,
        "egmo": 66.0,
        "rmm": 74.0,
        "bmo": 64.0,
        "jbmo_selection": 67.0,
        "jbmo": 58.0,
        "baltic_way_shortlist": 74.0,
        "baltic_way": 68.0,
        "hmmt_subject": 66.0,
        "hmmt_team": 67.0,
        "hmmt": 60.0,
        "hmmt_general": 52.0,
        "hmmt_guts": 50.0,
        "obm_level1": 42.0,
        "obm_level2": 50.0,
        "obm_level3": 59.0,
        "obm_university": 68.0,
        "obm": 56.0,
        "cmo": 69.0,
        "iranian_olympiad_selection": 75.0,
        "iranian_olympiad": 65.0,
        "mongolian_olympiad": 62.0,
        "jmo_camp": 80.0,
        "jmo_final": 70.0,
        "jmo_preliminary": 57.0,
        "jmo": 65.0,
        "belarusian_olympiad": 63.0,
        "estonian_olympiad": 62.0,
        "estonian_competition": 57.0,
        "bulgarian_competition": 57.0,
        "saudi_competition": 56.0,
        "aime": 54.0,
        "amc12": 43.0,
        "amc10": 38.0,
        "amc8": 30.0,
        "kangaroo": 24.0,
        "national_olympiad": 61.0,
        "other_olympiad": 55.0,
        "math_competition": 45.0,
        "unknown": 50.0,
    }.get(family, 50.0)


def problem_position_adjustment(family, number):
    """Use only a real printed problem number; never invent a position."""
    if number is None:
        return 0.0
    number = int(number)

    if family == "imo":
        return {1: -11.0, 2: -5.5, 3: 5.0, 4: -9.0, 5: -2.0, 6: 8.0}.get(number, 0.0)
    if family in {"imo_shortlist", "imo_team_selection", "china_team_selection"}:
        return min(9.0, max(-2.0, (number - 2) * 1.5))
    if family == "baltic_way":
        # The official contest contains a set of proof problems; no guaranteed
        # monotonic order is assumed in the absence of a verified paper position.
        return 0.0
    if family == "hmmt_subject":
        # HMMT Subject Tests contain 10 short-answer questions of increasing difficulty.
        return min(4.5, max(-4.5, (number - 5.5) * 1.0))
    if family == "hmmt_general":
        # HMMT General Test contains 20 short-answer questions of increasing difficulty.
        return min(4.5, max(-4.5, (number - 10.5) * 0.45))
    if family == "aime":
        return min(11.0, max(-10.0, (number - 8) * 1.5))
    if family in {"amc12", "amc10", "amc8"}:
        return min(10.0, max(-10.0, (number - 13) * 0.8))
    if family in {
        "usamo", "apmo", "egmo", "rmm", "bmo", "jbmo", "jbmo_selection",
        "cmo", "iranian_olympiad", "iranian_olympiad_selection",
    }:
        return {1: -6.0, 2: -2.0, 3: 4.0, 4: -5.0, 5: 0.0, 6: 6.0}.get(number, 0.0)
    return min(6.0, max(-6.0, (number - 4) * 1.2))


def log_signal(value, saturation):
    value = max(0, int(value or 0))
    return 100.0 * min(1.0, math.log1p(value) / math.log1p(saturation))


def statement_complexity(problem_text):
    text = clean(problem_text)
    if not text:
        return 50.0
    words = len(re.findall(r"\b[\w]+\b", text, flags=re.UNICODE))
    math_tokens = len(re.findall(r"\\[A-Za-z]+|[=<>≤≥≠∑∫√]|[$]", text))
    constraints = len(re.findall(
        r"\b(?:positive integer|pairwise distinct|for all|there exists|divisible|"
        r"integer|prime|real number|nonnegative|at least|at most|iff|if and only if)\b",
        text, re.I
    ))
    return (
        0.55 * log_signal(words, 220)
        + 0.25 * log_signal(math_tokens, 20)
        + 0.20 * log_signal(constraints, 8)
    )


def solution_complexity(solution_text):
    text = clean(solution_text)
    if not text:
        return 45.0  # Unknown solution is neutral, not evidence of an easy problem.

    words = len(re.findall(r"\b[\w]+\b", text, flags=re.UNICODE))
    equations = len(re.findall(
        r"\\begin\{(?:align|equation|gather)|\\\[|\\\(|[$]|=|"
        r"\\(?:frac|sum|prod|int|sqrt|cdot|times|equiv|implies|iff|leq|geq|notin)|[∑∫≤≥≠]",
        text, re.I
    ))
    reasoning = sum(len(re.findall(p, text, re.I)) for p in (
        r"\btherefore\b", r"\bhence\b", r"\bthus\b", r"\bit follows\b",
        r"\bconsequently\b", r"\bwe conclude\b", r"\bobserve that\b",
        r"\bnotice that\b", r"\bwhich implies\b"
    ))
    proof = sum(len(re.findall(p, text, re.I)) for p in (
        r"\bproof\b", r"\bprove\b", r"\bshow that\b", r"\bsuppose\b",
        r"\bassume\b", r"\bcontradiction\b", r"\binduction\b", r"\blemma\b"
    ))
    cases = sum(len(re.findall(p, text, re.I)) for p in (
        r"\bcase\s+(?:\d+|[a-z])\b", r"\botherwise\b", r"\bsplit into\b",
        r"\bdepending on\b", r"\bconsider separately\b"
    ))
    paragraphs = len([part for part in re.split(r"\n\s*\n", text) if part.strip()])
    numbered_steps = len(re.findall(r"(?m)^\s*(?:\d+[.)]|step\s+\d+|[a-z][.)])", text, re.I))
    steps = max(paragraphs, numbered_steps)
    return (
        0.17 * log_signal(words, 900)
        + 0.17 * log_signal(equations, 22)
        + 0.19 * log_signal(reasoning, 10)
        + 0.17 * log_signal(proof, 7)
        + 0.14 * log_signal(cases, 6)
        + 0.16 * log_signal(steps, 12)
    )


def domain_prior(domain, topics):
    text = " ".join([clean(domain), *[clean(item) for item in (topics or [])]]).lower()
    if "combinatorics" in text or "discrete" in text:
        return 62.0
    if "number theory" in text:
        return 61.0
    if "geometry" in text:
        return 59.0
    if "algebra" in text:
        return 56.0
    if "calculus" in text or "analysis" in text:
        return 58.0
    if "statistics" in text or "probability" in text:
        return 52.0
    return 55.0


def format_adjustment(problem_type):
    kind = clean(problem_type).lower().replace("_", " ")
    if "proof" in kind:
        return 2.5
    if "multiple choice" in kind or kind == "mcq":
        return -3.0
    if "answer only" in kind or "final answer" in kind:
        return -1.5
    return 0.0


def estimate_problem(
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
    year=None,
    problem_number=None,
    section=None,
    aops_reference_url=None,
    aops_match_status="not_checked",
    aops_solution_text=None,
):
    family = competition_family(competition, country, source_booklet, booklet_source, section)
    contest = contest_level_prior(family)
    parsed_year = parse_year(competition, year)
    number = parse_problem_number(problem_number)
    position = problem_position_adjustment(family, number)
    statement_score = statement_complexity(problem_text)
    solution_source = solution_text or aops_solution_text
    solution_score = solution_complexity(solution_source)
    domain_score = domain_prior(domain, topics)
    format_delta = format_adjustment(problem_type)

    raw = (
        0.68 * (contest + position)
        + 0.19 * solution_score
        + 0.09 * statement_score
        + 0.04 * domain_score
        + format_delta
    )
    raw = min(MAX_PROBLEM_RATING, max(MIN_PROBLEM_RATING, raw))

    has_aops_match = clean(aops_match_status).lower() == "matched" and bool(aops_reference_url)
    metadata_count = sum(bool(clean(item)) for item in (competition, country, domain))
    confidence = 0.28 + 0.07 * metadata_count
    if parsed_year is not None:
        confidence += 0.08
    if number is not None:
        confidence += 0.08
    if solution_source:
        confidence += 0.10
    if topics:
        confidence += 0.04
    if has_aops_match:
        confidence += 0.12
    confidence = round(min(0.82, confidence), 2)

    components = {
        "contest_family": family,
        "contest_prior": round(contest, 1),
        "problem_position_adjustment": round(position, 1),
        "solution_complexity": round(solution_score, 1),
        "statement_complexity": round(statement_score, 1),
        "domain_prior": round(domain_score, 1),
        "format_adjustment": round(format_delta, 1),
        "peer_adjustment": 0.0,
        "aops_reference_used": bool(has_aops_match),
        "aops_note": "Reference match only; no public numeric Alcumus item score was available.",
    }
    return {
        "rating": round(raw, 1),
        "source": "aops_reference_estimate" if has_aops_match else "contest_estimate",
        "confidence": confidence,
        "aops_match_status": clean(aops_match_status).lower() or "not_checked",
        "aops_reference_url": aops_reference_url if has_aops_match else None,
        "competition_year": parsed_year,
        "problem_number": number,
        "problem_section": clean(section) or None,
        "components": components,
        "family": family,
        "cohort": f"{family}:{parsed_year}" if parsed_year is not None else f"{family}:no-year",
    }


def calibrate_peer_ratings(records):
    """Nudge preliminary scores by their rank among genuinely comparable peers.

    Groups are same contest family + year when possible. For broad/unknown contests,
    compare only a sufficiently large same-family/domain cohort. The adjustment is
    deliberately small (at most +/- 3.0), so it refines rather than replaces
    contest-level evidence.
    """
    evaluated = []
    groups = {}
    estimate_fields = (
        "problem_id", "competition", "country", "domain", "problem_type",
        "problem_text", "solution_text", "topics", "source_booklet",
        "booklet_source", "year", "problem_number", "section",
        "aops_reference_url", "aops_match_status", "aops_solution_text",
    )
    for row in records:
        estimate_input = {key: row.get(key) for key in estimate_fields}
        estimate = estimate_problem(**estimate_input)
        evaluated.append((row, estimate))
        family = estimate["family"]
        year = estimate["competition_year"]
        domain = clean(row.get("domain")).lower() or "unknown"
        if year is not None and family != "unknown":
            key = ("contest_year", family, year)
        elif family != "unknown":
            key = ("family_domain", family, domain)
        else:
            key = ("domain_format", domain, clean(row.get("problem_type")).lower())
        groups.setdefault(key, []).append(estimate)

    output = {}
    for row, estimate in evaluated:
        family = estimate["family"]
        year = estimate["competition_year"]
        domain = clean(row.get("domain")).lower() or "unknown"
        if year is not None and family != "unknown":
            key = ("contest_year", family, year)
        elif family != "unknown":
            key = ("family_domain", family, domain)
        else:
            key = ("domain_format", domain, clean(row.get("problem_type")).lower())

        peers = groups[key]
        adjustment = 0.0
        if len(peers) >= 3:
            ordered = sorted(peers, key=lambda item: (item["rating"], clean(item.get("problem_id")) if isinstance(item, dict) else ""))
            # Deterministic mid-rank percentiles, with ties sharing their position.
            rank_values = [item["rating"] for item in ordered]
            current = estimate["rating"]
            lower = sum(value < current for value in rank_values)
            equal = sum(value == current for value in rank_values)
            percentile = (lower + max(1, equal) / 2.0) / len(rank_values)
            adjustment = (percentile - 0.5) * 6.0

        final_rating = round(min(100.0, max(0.0, estimate["rating"] + adjustment)), 1)
        estimate["rating"] = final_rating
        estimate["components"]["peer_adjustment"] = round(adjustment, 1)
        if abs(adjustment) > 0:
            estimate["source"] += "+peer_calibrated"
        estimate["confidence"] = round(min(0.88, estimate["confidence"] + (0.04 if len(peers) >= 3 else 0.0)), 2)
        output[clean(row.get("problem_id"))] = estimate
    return output


def estimate_problem_difficulty(**kwargs):
    """Backward-compatible score-only interface."""
    return estimate_problem(**kwargs)["rating"]
