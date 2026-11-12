# Shell theme foundation

## Shell palette

`src/styles/shell-palette.css` defines shared shell colors and primitive dimensions. Both CherryPlayWeb and CherryPlayList load it through `@cherryplay/components/styles/primitives.css` and set `data-shell-theme="dark"` on the document element. The shell's primary accent is blue (`#4a9eff`).

Party pages and desktop previews use the independent PartyTheme through `data-theme`. Theme-specific navigation, controls and portal content resolve their local theme variables; unrelated workspace content remains in the shell context. See `CherryPlayWeb/docs/pages.md` for the route boundaries.

## Semantic color roles

This is the reference for shell color-token meanings. Interface design rules live in
`../../.codex/guidelines/ui-design.md`, which links here. The token names describe
roles, not a scale for freely choosing darker or lighter surfaces. These roles
apply to the shell; PartyTheme keeps its independent visual design.

### Surfaces

- `--bg-primary`: the application frame and base page canvas behind work areas.
- `--bg-secondary`: workspace and panel surfaces, including their headers,
  navigation and content areas. A new desktop workspace uses this surface
  consistently with the existing player and playlist.
- `--bg-tertiary`: individual content items and controls placed on a panel, such
  as track rows, file cards and secondary buttons.
- `--bg-hover`: the hover surface for an interactive item. It is a state, not a
  resting panel background.
- `--selected-bg` and `--selected-border`: the fill and border of a selected
  content item. Preserve both indicators; selection and playback are separate
  states.

Use the existing track-row styles in CherryPlayList for row surfaces, selection,
rounding and density. Additional library columns may change the row layout, but
must not introduce a separate row palette or fixed heights that bypass the
application's `--track-item-padding` and `--track-item-margin` settings.

### Text and boundaries

- `--text-primary`: main readable content, titles and track names.
- `--text-secondary`: supporting content, metadata and ordinary secondary
  controls, including duration and BPM.
- `--text-tertiary`: low-priority hints, placeholders and supplementary labels.
- `--text-disabled`: unavailable controls; not ordinary metadata.
- `--text-on-accent`: text placed on a filled accent action.
- `--border-color`: quiet structural separators between panels and sections.
- `--ui-border`: visible outlines of controls and bounded UI elements.
- `--ui-shadow` / `--shadow`: overlay elevation; not a substitute for panel
  boundaries.

### Accent and status

- `--accent-primary`: the shell's blue action and focus accent.
- `--accent-primary-hover`: the hover color for a filled primary action.
- `--accent-primary-light`: a subtle accent wash, such as active navigation.
  Content selection uses `--selected-bg` and `--selected-border`.
- `--accent-secondary`: a supporting accent from the existing palette, not a
  separate workspace theme.
- `--state-error`, `--state-warning`, `--state-success` and `--state-info`:
  semantic statuses. Use them when communicating the corresponding state,
  rather than as decorative colors.
- `--state-error-bg` and `--state-error-text`: the surface and text of an error
  message.

Changing a token's value belongs in `src/styles/shell-palette.css`. Changing
which role an element uses belongs in that element's styles; avoid local copies
of palette values.

## Boundary contract

- `data-shell-theme` selects the application shell palette. It does not identify a PartyTheme.
- PartyTheme variables are declared on elements carrying `data-theme`. Their local values override inherited shell tokens inside party content.
- `data-theme` is scoped to a PartyTheme root. `applyPartyTheme` requires that root element and does not apply a theme to `document.documentElement`.
- A portal rendered under `document.body` inherits the document shell palette. Theme-specific portal content must keep a `data-theme` wrapper, as the spring-cross-step cancellation tooltip already does.
- Shell primitive CSS reads semantic tokens such as `--accent-primary`, `--state-error`, and `--ui-border` on the primitive element. It does not cache them in inherited `--cp-*` aliases, so a primitive placed inside a PartyTheme can resolve that theme's local values.
- `--cp-*` remains the namespace for primitive dimensions and sizes. PartyTheme keeps control of its own `data-theme` variables and does not need to set `data-shell-theme`.

## CherryPlayList integration

CherryPlayList's `src/styles/index.css` imports shared `primitives.css` first and app-specific `variables.css` second. The latter supplies List-specific spacing, typography and layout-edit tokens. `entry.tsx` loads PartyTheme styles separately after the shell and List styles. Workspace geometry and edit-mode tokens remain List-owned.
