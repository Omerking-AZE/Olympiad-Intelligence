# Problem difficulty ratings

## Scale

Each problem has a continuous difficulty score from **0.0 to 100.0**, stored to
one decimal place only. It is on the same broad direction as the platform's
student skill ratings: higher means a harder problem / a stronger student level.
The score is a problem estimate, not a prediction that a student with the same
number will solve it with certainty.

## AoPS references

AoPS describes Alcumus as an adaptive system that compares student-topic ratings
with problem scores and updates those ratings from right/wrong responses. Its
public technical explanation gives the model shape, but the individual internal
Alcumus item scores are not exposed as a public contest-wide lookup table.

The reference workflow therefore does not pretend to copy an unavailable
numeric AoPS score. Instead:

1. The contest-catalog script downloads a compact public IMO catalog whose
   source URLs point to AoPS Wiki problem pages.
2. The recalculation script compares MathNet statements only against same-year
   IMO candidates.
3. A match is accepted only when the text similarity and best-vs-second-best
   margin meet conservative thresholds. Lower-confidence candidates are marked
   review, not attached as sources.
4. An accepted AoPS URL and exact problem number become reference evidence.
   The item's numeric score remains an OI estimate informed by contest level,
   problem position, and solution structure; it is never labeled an AoPS item score.

The current MathNet v0 schema has a stable record ID, contest name, statement,
provided solutions, image data, country, topics, language, and problem type.
It does not consistently include a year or printed problem number for every
record, so those are used only when present in a trustworthy contest name or
high-confidence AoPS match. No problem number is fabricated.

## Initial estimate

Contest-specific profiles (rating method version 3) also distinguish HMMT General/Subject/Team/Guts rounds when round metadata is present; Baltic Way and its shortlist; JBMO and its selection shortlist; Brazilian OBM Levels 1–3 and university category; and explicitly named national team-selection tests. A generic "Team Selection Test" is not assumed to be an IMO team-selection test. When a round or level is absent from the source metadata, the classifier uses the broader contest family rather than guessing.

The initial estimate combines:

- 68% contest-level baseline plus a real printed problem-position adjustment;
- 19% reference-solution structure (proof/reasoning indicators, equations,
  cases, number of steps and length);
- 9% statement complexity;
- 4% mathematical domain;
- a small problem-format adjustment for proof-only, answer-only and MCQ records.

Contest baselines distinguish, for example, IMO, IMO Shortlist, explicitly named IMO team-selection tests, HMMT rounds, Baltic Way, JBMO stages, Brazilian OBM levels, USAMO, APMO,
EGMO, RMM, national olympiads, AIME, AMC and junior contests. Position is used
only when the number is known. It is a coarse prior, not a claim that all years
or all problem sets follow an identical difficulty order.

A missing solution is not treated as proof that a problem is easy. It receives a
neutral solution-complexity contribution.

## Comparing similar problems

After preliminary scoring, problems are ranked against comparable peers:
- primarily the same contest family and year;
- otherwise the same contest family and mathematical domain;
- for unknown contests, a sufficiently large domain/format group.

This peer comparison can move the preliminary value by at most 3.0 points in
either direction. It refines contest and solution evidence without letting an
unrelated global ranking dominate the estimate. Ties may share the same score;
the system does not add arbitrary ID-based noise simply to force uniqueness.

## Provenance and confidence

The database stores the score, one-decimal precision, source method,
heuristic confidence, method version, feature breakdown, AoPS match status and
optional AoPS reference URL. Confidence is a quality indicator for the
available evidence, not a calibrated probability.

Useful statuses:
- matched: a high-confidence AoPS Wiki statement match;
- review: a plausible but unconfirmed candidate;
- no_match: a catalog was checked, with no confident match;
- not_checked: no catalog was available / no applicable catalog record.

## Future student-performance calibration

For each recorded attempt, the platform also stores:
- the student's relevant skill rating immediately before the attempt;
- the problem difficulty score used at that time;
- the observed outcome (solved or attempted).

The initial scoring pass does not use those observations. Once enough attempts
exist across a range of student levels, a later item-response / Elo-style
calibration can move problem ratings based on which skill levels solve or miss
each problem. Historical attempt-time ratings are preserved so later changes
do not rewrite the evidence that was actually observed.

## Running the initial rating migration

Run the following commands in the same environment and with the same database
configuration used by the API:

    python src/build_contest_catalog.py
    python src/recalculate_problem_difficulty.py

The recalculation is safe to rerun. It changes only problem difficulty fields
and optional problem-reference metadata; it does not alter accounts, existing
student skill ratings, prior attempt outcomes, translations, or AI-review data.

New MathNet imports get an initial 0.0–100.0 estimate immediately. Run the
recalculation command after importing when the AoPS IMO catalog is available,
so exact references and peer comparisons are applied too.
