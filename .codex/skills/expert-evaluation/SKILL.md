---
name: expert-evaluation
description: Evaluate a product or UX idea through stakeholder perspectives when the user explicitly asks for an expert panel or multi-role assessment.
---

# Expert evaluation

Produce a multi-perspective assessment, without implementing the proposal.
Ordinary advice, feasibility questions, and implementation requests do not
trigger a panel. Creating or editing this skill also does not request a panel.

## Shared brief

Restate the idea, intended audience, decision to make, and known constraints.
Read only project documentation relevant to that idea. Do not preload old TODOs,
unrelated module documents, or archived UX proposals. Distinguish current
behavior, agreed target behavior, and assumptions. Ask a focused question only
if a missing fact would materially change the assessment; otherwise label it.

## Independent perspectives

Use Codex collaboration tools to assign independent read-only assessments with
the same brief. For the default CherryPlay panel, use five subagents:

- DJ/organizer: preparation, live operation, recovery, session safety.
- UX/design: discoverability, cognitive load, accessibility, interaction clarity.
- Developer: fit with current and target architecture, migration risks, effort.
- Marketing: audience, positioning, onboarding, value proposition.
- Regular user: first-use comprehension, jargon, confidence, likely confusion.

Respect roles or panel size explicitly chosen by the user. Inherit the parent
model by omitting model/reasoning overrides. Launch independent assessments
concurrently when slots permit;
otherwise schedule batches. If collaboration is unavailable, disclose that and
provide a single-agent assessment through the requested lenses instead of
claiming that independent agents participated.

Each subagent receives the brief, relevant verified evidence, one lens, and this
output contract: verdict, main benefits, risks, assumptions, and one concrete
refinement. Use the user's language. Keep responses concise. No file edits,
implementation, or other subagents. Do not feed one role's answer to another
before its initial assessment.

## Synthesis

Lead with the recommendation and principal tradeoff. Summarize each role,
agreements, meaningful disagreements, and the assumptions that could reverse
the recommendation. End with a concrete next step or validation experiment.
Do not treat majority agreement as proof or suppress minority objections.

These are simulated stakeholder perspectives, not interviews, market research,
or empirical evidence. Never invent user quotations, competitor facts, or
precise effort estimates. Label estimates and propose how to verify them.
Return the synthesis without starting implementation unless it was separately
authorized by the user.
