# Problem difficulty ratings

The problem rating is an initial, deterministic estimate on Olympiad Intelligence's
existing 1–99 scale. It is separate from the student's skill rating and is not an
official AoPS/Alcumus score.

The estimator combines:
- contest-level priors where source metadata supports a recognizable contest;
- solution structure (length, equations, reasoning, proof, cases and steps);
- statement complexity;
- mathematical domain and answer/proof format;
- a small deterministic per-problem offset so otherwise-identical metadata does
  not collapse to the same rounded score.

AoPS/Alcumus-style ratings are useful conceptual references, but MathNet v0 does
not provide a reliable AoPS problem URL or a consistent contest problem number for
every row. The contest anchor is therefore a prior, not a claimed individual AoPS
match. Missing solutions are neutral, never treated as evidence that a problem is
easy.

Recalculate an existing database with:

```bash
python src/recalculate_problem_difficulty.py
```

New imports calculate the score as part of record creation. Recalculation is
idempotent and updates only `problems.difficulty_score`; accounts, attempts,
translations, and AI-review request data are untouched.

Future calibration should use observed solve rates, student skill at attempt time,
attempt counts, and reviewed problem-to-contest metadata. Small samples should be
shrunk toward the initial prior rather than treated as definitive.
