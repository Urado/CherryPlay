---
name: release-health-checks
description: Run CherryPlay's full release health suite when explicitly asked to verify all projects or release readiness.
---

# CherryPlay release health checks

Use for an explicit full-repository build/health/release-readiness request. Ordinary feature work uses the root AGENTS.md policy for affected tests and final lint instead of this full suite.

Read [checks.md](references/checks.md) for the PowerShell entrypoint and options. Run it directly without loading the source into context; inspect relevant implementation/package/workflow files only when modifying the checks or diagnosing a mismatch. Preserve unrelated changes. Dependencies are reused by default; `-Install` restores existing lockfiles with `npm ci` when the requested validation needs it. Do not fall back to `npm install`, modify lockfiles, or run source fix commands as health checks.

The runner composes backend, frontend, and desktop checks in dependency order and blocks dependent steps after prerequisite failures. Use `-DryRun` to inspect the plan without running commands. Request narrow sandbox escalation for a blocked Docker-dependent area command; do not request Full Access. Docker image builds remain opt-in via `-Docker` and require a corresponding user request.

Report each check as passed, failed, skipped, or not run. Include actionable failure detail and disclose missing Docker/network/platform coverage. Never call the local suite equivalent to all CI or a packaged production release.
