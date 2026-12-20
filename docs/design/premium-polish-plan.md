# Premium polish pass (Dec 2026)

Goal: small details that make Kaify feel finished and premium, without
changing the brand colours or the layout. Built from a screen-by-screen audit
of the member app (home, messages and chat, analytics, library, trophy road,
streak, settings, account, nav, sheets, toasts). Palettes from the Dec 16
colour study were not picked, so they stay out of scope.

## Principles

1. Every tap answers: a press scale on anything tappable, eased with
   `--dur-press` / `--ease-ink`, never fighting an entrance animation.
2. Numbers never jitter: tabular figures wherever a value counts or changes.
3. No loading screens after the intro: skeletons shaped like the content,
   space reserved so nothing jumps.
4. One design language: colours, radii and easing come from `tokens.css`,
   not hand-written hex, Tailwind greys or stock purples.
5. Comfortable on a phone: 44 px tap targets, hover styles only on devices
   that hover, visible keyboard focus.

## Phases

### 1. Touch and feedback
- Press feedback uses the `scale` property, so `.ink-enter` / inbox entrance
  animations (which hold `transform`) no longer swallow it (inbox cards, team
  card, analytics insight, chat chips, send button).
- Press states for home's Maya button and card header links, settings text
  actions; one disabled style for `.ink-button` / `.ink-icon-button`.
- Visible focus ring on settings selects and inputs.
- Hover rules only under `@media (hover: hover)` (no stuck hover after a tap).
- Primary button hover brightens smoothly instead of a gradient jump.
- Bottom nav slides away with the keyboard instead of vanishing.
- 44 px hit areas for small header actions, segmented options, chips, links.

### 2. Numbers and type
- Tabular figures on home "kcal left", analytics left/over pill, streak reward.
- `text-wrap: balance` on titles and the home name, `pretty` on quotes and
  coach lines, long names wrap instead of overflowing.
- Small-caps labels share one letter-spacing (`.08em`).

### 3. Loading without loading screens
- One chat skeleton shaped like message bubbles for route, page and panel.
- Account and membership show their skeleton instead of a spinner.
- Home week card keeps its height while analytics loads.
- Route skeletons use the real card radii.

### 4. One design language
- Radius scale gains `--r-hero` (22 px); off-scale radii map to the tokens.
- Calorie, "over" and header colours use `--accent`, `--gold`, `--bad`,
  `--ember`; chat composer and banners use the app's own near-black.
- Composer default accent and user bubble use the brand violet tokens.
- Toasts and empty states use the ink surfaces and status tokens.
- Typing indicator takes the coach's colour.
- Emoji used as icons replaced by the icon set.
- Hand-written easing curves replaced by `--ease-ink` / `--spring`.

## Out of scope
- Palette switch, layout changes, new screens.
- The app shell's own screens (`native-app/`) change only with a store build.
