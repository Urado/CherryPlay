# C# structure and target architecture

These are requirements for new and changed design, even where legacy code has
not reached the target. Move the affected behavior toward the target without
turning an unrelated small change into a repository-wide rewrite. Identify
legacy blockers rather than reproducing them as a design convention.

## Layers and dependency direction

Use an onion architecture with Domain at the center, Application around it,
and HTTP/persistence adapters outside. Controller -> application service ->
repository describes the request flow; dependencies point inward through ports.
Keep useful existing paths: domain concepts and ports in `Core/`, orchestration
in `Core/Services/`, repository implementations in `Infrastructure/Repositories/`,
and EF configuration/persistence in `Infrastructure/Persistence/`.

- Controllers handle HTTP binding, shape validation, auth metadata, DTO mapping,
  and status codes. They invoke application use cases; no business invariants,
  repositories, or DbContext in controllers.
- Application services are thin: load aggregates through ports, invoke domain
  behavior, coordinate authorization/use-case flow and transactions, and persist
  results. Return domain/use-case result types, not `IActionResult`.
- Entities, aggregates, and value objects own business behavior and invariants.
  Expose intention-revealing operations and protect state from arbitrary public
  mutation. Use domain services only for rules that do not belong to one entity
  or value object. Keep HTTP, DbContext/EF operations, and infrastructure I/O out
  of domain logic; configure persistence externally where practical.
- Repositories implement persistence and query concerns. Domain rules belong in
  the model, not hidden in repository filtering. Application/domain-owned ports
  live in `Core/Interfaces/`; Infrastructure implements them. Do not add a generic
  repository, event bus, CQRS layer, or domain events without a concrete need.
- Database constraints back up invariants but do not replace domain validation.
  Avoid models that are only getters/setters with all behavior in services.

## Files and public contracts

- One top-level type per file, with the file named for the type. This includes
  interfaces, records/DTOs, enums, test doubles, and helper types. Do not collect
  unrelated small types in a shared file. Nested types may stay with their
  enclosing type when they are private implementation details used only there;
  extract them when they become large or independently meaningful.
- Use file-scoped namespaces matching the owning project and folder, with one
  compact block of usings.
- Use consistent persistence names (`IFooRepository`, `EfFooRepository`,
  `InMemoryFooRepository`) instead of parallel Store/Registry names for one port.
- Public collection contracts use `IReadOnlyList<T>` when order/indexing matters,
  otherwise `IReadOnlyCollection<T>`. Protect aggregate collections with immutable
  values or read-only views over private storage; an interface alone does not
  prevent mutation of an exposed backing `List<T>`.
