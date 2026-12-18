---
name: rules-eval
description: Check that a change to the 2d-images rules (rules/_core.md, a category file, category.json) did not break products already approved. Use after editing anything under rules/ or the prompt code in wizard-server.ts, or when the user asks to run or accept evals.
---

# Rules regression check (2d-images)

Rules are picked from the product's API category names (never the product id or name): shared core + one category file. A change in a category file only affects products of that category. A change in `rules/_core.md` or `thumbnail.md` affects every category.

## Steps

1. Run the unit tests: `yarn -s test` (must be all green first).
2. See what changed, for free: `yarn eval --dry`. It lists approved products whose prompt fingerprint now differs. Products that did not change are skipped.
   - Edited one category → only that category's products should appear. If others appear, the edit leaked: stop and report.
   - Edited the core → every category appears, which is expected.
3. Re-run only the changed products: `yarn eval` (the wizard must be running: `yarn wizard`). Narrow it with `yarn eval --category <folder>` (for example `--category textile`).
4. Read `evals/_last-run.md`. 🔴 = a view was lost or changed in a major way, 🟡 = cosmetic, ✅ = same. Report each 🔴 with the product id and what differed. Do not accept a baseline yourself.
5. Each re-run is saved as a new copy (`evals/<id>/latest.json`, history in `evals/<id>/runs/`); the old `baseline.json` stays untouched.
6. Only when the user says the new result is right: `yarn eval accept <product id>` (it promotes that product's newest re-run to the baseline).

## Notes

- Baselines are `evals/<id>/baseline.json` (git-ignored), created when a product is saved to the output file.
- Old baselines may lack the product's category names; they then show a category change and must be re-run once and re-accepted.
- `yarn eval --all` re-runs everything; use it only after changing prompt code in `wizard-server.ts`.
- `yarn rules` prints the prompt fingerprint of the core and of each category (a fingerprint that did not change means a byte-identical prompt).
- The `RULES_USE_FAMILIES` switch is off: family files are not used right now.
