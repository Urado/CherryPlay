# Strict resource REST and API contracts

These requirements apply to new and changed HTTP API design. Legacy violations
do not relax them. Preserve compatibility deliberately: when migrating a legacy
route, plan the replacement and any explicitly agreed transition; do not silently
break clients or expand legacy RPC conventions. Unrelated routes do not require
an opportunistic rewrite.

## Routes and behavior

- Use plural resource nouns under `/api/`; do not put commands/verbs in paths
  such as `/login`, `/register`, `/grant`, `/complete`, `/exchange`, or new RPC
  endpoints under `/auth/*`. Model the domain resource or event instead.
- Keep resource nesting to at most two collection levels. Put list filters in
  query parameters; do not encode actions or filters as path verbs.
- Resource creation uses POST, 201, and Location. Use HTTP methods according to
  their semantics. Make writes idempotent where retries require it; a repeated
  client-supplied event/resource ID must not create a duplicate or silently
  accept a conflicting payload.
- Append-only history/events expose GET/POST; do not rewrite or delete previous
  facts through PUT/PATCH/DELETE. Record a new fact as a new event/resource.
  Batch operations in one body only when they form one business transaction.
- Use 400 for validation, 401 for missing/invalid authentication, 403 for an
  authenticated caller denied a protected operation, 404 for missing resources,
  and 409 for conflicts. Auth/policy denials needing client action use stable
  ProblemDetails types and machine-readable extensions.
- Use `application/problem+json` for API errors with stable product-domain type
  URIs. No stack traces or SQL details in production responses.
- Do not add a redundant status/catalog endpoint when the client already has
  the IDs/hashes and the write can report missing prerequisites in its response.

## Discoverability and source contracts

- Every routable HTTP API operation, including mapped health/metrics endpoints,
  must appear in generated OpenAPI. Give operations stable methods, paths,
  operation IDs, summaries, and descriptions. Infrastructure endpoints are not
  exempt simply because they use endpoint mapping rather than controllers.
- Maintain an automated route-to-OpenAPI completeness check. Any necessary
  exclusion must be narrow, explicitly justified, and tracked; never silently
  omit API operations. Follow the testing contract when changing existing checks.
- Keep relevant HTTP routes and payloads in `CONTRACTS.md` and its server API
  index synchronized. OpenAPI does not replace the domain contracts.
- SignalR methods/events are a separate contract; do not disguise them as HTTP
  operations or claim OpenAPI covers them. Document relevant changes separately.
