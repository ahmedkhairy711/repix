# Research: UI Refresh

## Icons

- **Decision**: Import from `@solar-icons/react/linear/<icon>` through one module, `components/ui/icons.ts`.
- **Rationale**: The package is 58 MB unpacked, so per-file imports keep dev server and bundles small, and one module keeps a single weight and one place to swap icons. Icons render `currentColor`.

## Motion

- **Decision**: CSS only, with duration and easing tokens in `globals.css`. No animation dependency.
- **Rationale**: The logo already animates through CSS. Everything required is transitions and keyframes, and hover motion can be gated behind `(hover: hover) and (prefers-reduced-motion: no-preference)`.

## Haptics

- **Decision**: `navigator.vibrate` behind `lib/haptics.ts`, disabled by reduced motion.
- **Rationale**: Supported on Android browsers. Safari on iOS has no Vibration API and desktops have no actuator. The iOS hidden-switch technique is undocumented, so it is rejected.

## Dropdowns

- **Decision**: Custom `Listbox` (button trigger + `role="listbox"`), replacing native `select`.
- **Rationale**: Native select cannot match the design across platforms or carry option descriptions. Keyboard parity is built in and tested.

## Confirmation

- **Decision**: Native `dialog` element with `showModal`, falling back to the `open` attribute.
- **Rationale**: Gives focus trap, Escape, and backdrop with no dependency.

## Reference Screens

- **Used**: inset brand panel with one strong statement (AMU), floating shell with rounded islands (TeamUnity, PrimeStay), filter pills with counts (Clerivo).
- **Rejected**: decorative charts, KPI grids, and promotional tiles, because Repix has no data to show yet and these are the filler this feature removes.
