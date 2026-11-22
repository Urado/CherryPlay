# CherryPlay UI design

These requirements apply to new and changed UI in CherryPlayList, CherryPlayWeb,
and shared Components. Move affected UI toward this target without turning an
unrelated change into a redesign. Existing deviations are not design precedent.

## Character and scope

- CherryPashkaParty is a compact, configurable desktop workspace inspired by the
  feel of Cursor, not a copy of its interface. Put the user's content and work
  first; use restrained surfaces, clear hierarchy, and minimal decoration.
- Web shares the shell's visual language and components, but may use larger
  headings, spacing and page layouts appropriate to reading, navigation and
  touch. Do not impose desktop panel density on public pages.
- PartyTheme is the independent presentation of party content for guests,
  including previews. Its visual identity, palette, typography and effects may
  differ from the shell. The controls around a preview remain shell UI.

## Shell foundations and components

- Before designing or implementing UI, inspect the existing components in the
  affected area and choose from the applicable catalog: the [CherryPlayList
  desktop catalog](../../CherryPlayList/docs/STANDARD_COMPONENTS.md) for desktop
  rows, lists, workspace headers and shell layout; the [CherryPlayComponents
  shell catalog](../../CherryPlayComponents/docs/SHELL_COMPONENTS.md) for shared
  shell primitives. The catalogs describe existing building blocks; confirm
  their current exports and usage in source before adding a new component.
- Reuse the selected standard components and preserve their shared behavior and
  settings. Do not create a parallel visual version of an existing row, list,
  header, button or control. For track lists, use `ListRow` and the configured
  row-size setting; keep scrolling inside the long-content region so panel
  controls remain available.
- If the catalogs and source contain no suitable component, create a reusable
  component when the need is shared; keep workflow-specific UI local. In either
  case use the shared shell tokens and primitives. Document the reason when a
  standard component cannot meet the requirement; deviations in form or
  behavior should serve a concrete interaction need, as with playback controls.
- Use a coherent icon set and visual weight throughout the shell, including new
  specialized icons. Provide accessible names and helpful tooltips for icon-only
  controls. Native system dialogs remain appropriate for operations such as
  choosing a file.
- Choose surface, text, border, selection and status colors according to the
  [semantic color roles](../../CherryPlayComponents/docs/SHELL_THEME.md#semantic-color-roles).
  That section is the single reference for token meanings; do not duplicate its
  definitions in workspace-specific styles or guides.
- The current shell is dark, with neutral surfaces and a fixed blue accent. Use
  the accent sparingly for key actions, selection and focus. Use semantic state
  colors for their meaning. Reference tokens by purpose instead of hard-coding
  colors, so a possible future light shell remains feasible; do not add a theme
  or accent selector as a consequence of this rule.
- Use system typography, restrained contrast levels, subtle borders and modest
  rounding. Use existing spacing, type and component-size tokens instead of
  treating every observed local value as a standard. Desktop-specific spacing
  and typography live in `CherryPlayList/src/styles/variables.css`.

## Layout and interaction

- Desktop workspace panels form a contiguous resizable grid. Separate dialogs
  and popovers visually; use nested cards where they help group content, not as
  mandatory decoration. Preserve configurable layouts and the existing track-row
  size setting; do not mistake it for an application-wide density setting.
- On narrow panels keep primary content and actions available; progressively
  collapse secondary labels and move secondary actions into an accessible menu
  when needed. Preserve access and readability at supported minimum sizes.
- Keep secondary actions visible but subdued, with stronger hover and keyboard
  focus feedback. Frequent row actions may be icon-only: removing one track is
  an ordinary editing action. Use text for primary actions and actions with
  substantial or difficult-to-reverse consequences. Do not force a primary
  button into a panel with no clear primary action.
- Provide clear hover, focus-visible, selected, disabled, loading and error states
  where applicable. Do not rely on color alone; maintain readable contrast and
  keyboard access. Scale notification prominence to severity, and give a useful
  next step for critical errors.
- Use semantic controls for actions, navigation and form fields, with associated
  labels and accessible names. Never remove a focus indicator without an equally
  visible replacement. Keep focus visible and unobscured; move, contain and
  restore focus appropriately for dialogs. Offer a pointer and keyboard
  alternative to drag gestures when the workflow permits one.
- Handle short and long user content, including track names, paths and project
  names, without losing essential actions or breaking layout. Keep action names
  consistent across controls, confirmations and feedback.
- Keep routine UI copy brief; use concise labels and icons, with explanations
  where needed. For a first-use or empty workspace, provide contextual guidance
  and actions where they help users begin. A temporary empty result, such as a
  filtered list, needs only a short relevant message. Learning illustrations,
  when used, follow the quiet shell style with restrained blue accents.
- Use moderate, purposeful motion for transitions and feedback; avoid continuous
  decorative motion and respect reduced-motion preferences.
- For substantial UI changes, inspect the result in the running application when
  feasible: check affected states, keyboard focus and supported narrow and regular
  sizes. Compare with the relevant design and report any unverified states or
  environment limitations. Scale verification to the change.

## PartyTheme boundary

`data-shell-theme` selects shell tokens; `data-theme` belongs to party content.
Do not impose shell styling or its fixed blue accent on PartyTheme. Keep themed
portal content within its own `data-theme` wrapper, and preserve local theme
values when shared primitives are used inside it. Follow the shell theme contract
and `THEMES.md` when changing this boundary.
