---
name: ui-review
description: Review CherryPlay desktop, web, or shared UI for visual design, usability, interaction and accessibility issues. Use for an explicit UI/design/UX review or audit, not for routine UI edits.
---

# CherryPlay UI review

Before reviewing, read the [CherryPlay UI design guideline](../../guidelines/ui-design.md) (repository path: `.codex/guidelines/ui-design.md`) and the relevant module documentation. Review the requested screens, changes or flows against that guideline. Follow the repository's review, documentation, test and tool instructions. This is a review: do not edit product code, tests or project data unless the user also asks for fixes.

## Scope and evidence

- Determine the affected surface and review boundary from the request and available context. If unspecified, use the current changes or a clearly relevant flow; state the chosen scope rather than auditing the entire product by default.
- Inspect the relevant implementation and shared components. Distinguish desktop shell, web shell and PartyTheme: the latter is intentionally independent, including in desktop previews. Do not flag ordinary track removal or specialized playback controls merely for differing from a generic design rule.
- When feasible, run or access the relevant application and inspect it visually. Use the desktop web demo with fixtures when appropriate; it does not prove Electron, real file access or live-server behavior. Use safe local or test data, avoid changing user data, and do not disturb existing services. Inspect representative normal, empty, populated and relevant error/loading/disabled/selected states, plus supported narrow and regular sizes, keyboard focus, menus and dialogs when applicable. Test reduced motion when relevant and available.
- Check semantic controls, names and labels, focus visibility and dialog focus management, contrast and non-color cues, long names and paths, accessible alternatives to drag, action wording, shared tokens and component use. Assess touch and mobile behavior for applicable Web surfaces rather than imposing mobile dimensions on desktop.
- Verify concrete observations against source and relevant contracts; cite precise file and line for code findings and identify the screen, state and reproduction steps for visual findings. Separate observed issues from inferred risks and unverified assumptions. Do not classify a deliberate PartyTheme or product decision as a defect.

## Report

Lead with actionable findings ordered by impact. For each, explain the user impact, trigger and evidence, with a precise location or reproduction steps and a proportional recommendation. Mention relevant strengths briefly. List the surfaces, states and sizes actually inspected, what could not be checked, and any environment limitations. If no actionable findings were confirmed, say so explicitly and report remaining coverage gaps. Do not imply a full audit, accessibility certification, or a passing check that was not performed.
