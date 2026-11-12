# Test-first development

The goal is an independent behavioral contract, not tests tailored to the
implementation. Agree on observable results, invariants, and failure cases
before implementing behavior. Prefer public behavior over internal structure.

- Write new tests before implementation when adding or correcting behavior.
  Run them to confirm the expected failure; a broken fixture or compilation
  error alone does not demonstrate the missing behavior. Then implement and
  rerun the affected tests. If a useful failing test cannot be established,
  explain the limitation rather than claiming a completed red/green cycle.
- Keep test design and production implementation as distinct phases. When work
  is delegated, give the test author/reviewer the requirements and relevant
  contracts, and hand the resulting tests to the implementation worker as
  read-only. Separate agents share files, so assignment alone is not isolation.
- Existing test files require explicit user permission to edit, even for a
  planned behavior change. New tests authored in this task can be refined during
  the test-design phase. Once handed to implementation, treat them as the agreed
  contract; an implementation worker must return a suspected test defect to the
  test author or user instead of changing it to fit its code.
- A faulty test or changed requirement can justify a revision. State the
  requirement, evidence, and proposed revision separately; obtain user permission
  when an existing test is involved. A failing implementation is not evidence
  that the test is wrong.
- Do not bypass this policy through snapshots, fixtures, assertion helpers,
  exclusions, coverage thresholds, or runner configuration. Keep legitimate
  test-only changes and production changes distinguishable in the report.

Run tests during the red/green cycle as needed; the end-of-task lint policy does
not postpone behavioral feedback. Finish with the affected regression checks
and report what actually ran. Do not add artificial tests for prose-only edits.
