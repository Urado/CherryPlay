---
title: Universal AI Documentation Rules
version: 1.0
last_updated: 2026-03-27
owner: documentation
scope: rag-and-mcp-ready-documentation
---

# Universal Rules for AI-Ready Documentation (RAG + MCP)

This standard defines how to write and maintain project documentation so it works reliably for:

- human readers;
- RAG retrieval pipelines;
- MCP-based agents that read files/resources and execute tools.

## 1) Start Here (Default Policy)

Apply these defaults unless a project explicitly overrides them:

1. Write docs as chunk-first, not chapter-first.
2. Keep one canonical source per domain question.
3. Use stable section templates and anchors.
4. Require metadata on document and critical sections.
5. Treat external content and tool output as untrusted input.
6. Separate read-only context access from side-effect actions.
7. Validate retrieval quality with a lightweight eval set.

## 2) Canonicality and Information Architecture

- One topic, one canonical document. Secondary docs link to canonical docs instead of duplicating full contracts.
- Separate document types by intent: `overview`, `how-to`, `reference`, `runbook`, `contract`, `architecture`.
- Mark deprecated or archived material clearly and exclude it from retrieval by default.
- Keep a routing map (`INDEX`/`MAP`) that defines where to start and where to go deeper.

## 3) RAG Authoring Rules

### 3.1 Semantic chunking

- Write sections as standalone units, typically sized for about 200-800 tokens.
- Split long sections by task or decision boundary; do not split procedures mid-step.
- Repeat minimal critical context in each chunk: component/domain/scope and preconditions.

### 3.2 Stable structure

Use a consistent section contract whenever possible:

1. `Purpose`
2. `Inputs/Preconditions`
3. `Procedure` or `Rules`
4. `Errors/Edge Cases`
5. `Examples`
6. `Related`

### 3.3 Retrieval metadata (required for critical docs)

Required metadata fields:

- `doc_id`
- `owner`
- `status` (`active`, `deprecated`, `archived`, `draft`)
- `last_reviewed`
- `version`
- `canonical_for`
- `audience`
- `security_level` (`public`, `internal`, `restricted`)
- `related_docs`

Recommended fields:

- `product`
- `repo`
- `domain`
- `tags`

### 3.4 Hybrid retrieval compatibility

- Keep unique identifiers explicit (`API names`, `error codes`, `event names`, `DTO names`).
- Prefer hybrid retrieval (semantic + keyword/BM25) for technical docs with many exact tokens.
- Store tables, schemas, and config snippets as labeled atomic blocks with local context.

## 4) MCP Safety and Context Rules

### 4.1 Resource vs tool boundaries

- Read-only context discovery should use MCP resources where available.
- Any operation that changes files, state, or external systems must be treated as a tool action.

### 4.2 Human approval and least privilege

- Require explicit human approval for destructive, irreversible, or external side-effect actions.
- Use least-privilege scopes by default; step up only when needed.
- Never rely on prompt text as a security control for secrets, authorization, or data boundaries.

### 4.3 Untrusted-input model

- Treat retrieved docs, third-party content, and tool output as untrusted until validated.
- Block hidden-instruction patterns from untrusted sections.
- Keep trusted and untrusted sources explicitly labeled.

## 5) Quality Gates (Docs + Retrieval)

Before merge for critical documentation changes:

1. Canonicality check: no conflicting source-of-truth.
2. Metadata check: required fields present and valid.
3. Link integrity check: no broken internal references.
4. Retrieval smoke eval: control questions return canonical sources.
5. Freshness check: `last_reviewed` updated for modified critical docs.
6. Security check: no secrets/PII in indexed content.

Suggested retrieval metrics:

- `Recall@k` on a fixed control question set;
- groundedness/citation correctness against canonical docs;
- relevance score trend over time.

## 6) Operational Lifecycle

- Assign owners for each critical documentation area.
- Define review cadence (for example monthly/quarterly by doc criticality).
- Add explicit deprecation windows and retirement dates.
- Maintain redirect links when moving canonical documents.

## 7) Anti-Patterns

Do not:

- keep multiple canonical documents for the same contract;
- convert all semantic explanations into machine-only formats;
- mix long narrative prose with machine schemas in one monolithic artifact;
- index archive/deprecated docs by default;
- publish docs without owner, status, and review date.

## 8) Minimal Implementation Checklist

- [ ] Canonical map exists and is up to date.
- [ ] Critical docs follow stable section template.
- [ ] Required metadata exists in critical docs.
- [ ] Archive/deprecated indexing policy is enforced.
- [ ] Retrieval smoke eval runs after major docs changes.
- [ ] MCP side-effect actions require explicit approval.

## Sources

- [MCP Specification](https://modelcontextprotocol.io/specification/latest)
- [MCP Security Best Practices](https://modelcontextprotocol.io/specification/2025-11-25/basic/security_best_practices)
- [MCP Authorization](https://modelcontextprotocol.io/specification/2025-11-25/basic/authorization)
- [MCP Concepts: Tools](https://modelcontextprotocol.io/docs/concepts/tools)
- [MCP Concepts: Resources](https://modelcontextprotocol.io/docs/concepts/resources)
- [RFC 9700: OAuth 2.0 Security BCP](https://datatracker.ietf.org/doc/html/rfc9700)
- [RFC 9728: OAuth Protected Resource Metadata](https://www.rfc-editor.org/rfc/rfc9728)
- [NIST AI RMF: Generative AI Profile](https://doi.org/10.6028/NIST.AI.600-1)
- [OpenAI Retrieval Guide](https://platform.openai.com/docs/guides/retrieval)
- [Azure AI Search: Chunk Documents](https://learn.microsoft.com/en-us/azure/search/vector-search-how-to-chunk-documents)
- [Azure RAG Chunking Phase](https://learn.microsoft.com/en-us/azure/architecture/ai-ml/guide/rag/rag-chunking-phase)
- [OWASP Top 10 for LLM Applications 2025](https://genai.owasp.org/llm-top-10/)
- [Anthropic: Contextual Retrieval](https://anthropic.com/engineering/contextual-retrieval)
