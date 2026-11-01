# Feature Specification: UI Refresh, Motion, Haptics & Removal of Filler UI

**Feature Branch**: `005-ui-refresh`

**Created**: 2026-11-01

**Status**: Approved

## Clarifications

### Session 2026-11-01

- Q: What does "animate our icon" cover? → A: Both the Repix logo mark and the interface icons. The logo gets entrance, hover, idle, and loading animations; interface icons respond to hover, press, and state changes.
- Q: Which screens are in scope? → A: Every screen that exists today: sign-in, create workspace, accept invitation, overview, and team, plus the app shell. No new product capability.
- Q: Can colors change? → A: No. The existing palette and semantic tokens stay as they are; only layout, components, and motion change.
- Q: What should happen to UI that describes features that do not exist? → A: Remove it. A screen shows only what a user can act on or what is true today.
- Q: Is haptic feedback possible everywhere? → A: No. Browsers expose vibration on Android only; iPhone browsers and desktops have no web vibration. Those users get visual press feedback, and nothing may depend on vibration.

**Input**: User description: "Use `@solar-icons/react`, animate our icon, use Spec Kit for the tasks, improve the UI/UX in the whole app with the attached references as inspiration while keeping our colors, add animation and haptic feedback including hover effects. Some components should not be there for the user and make the app feel created by AI: remove them, and everything should be solid."

## User Scenarios & Testing _(mandatory)_

### User Story 1 - Only Real, Useful UI (Priority: P1)

A business owner opens Repix and sees only things that are true and usable today. Nothing implies a feature is running when it is not, and nothing exposes engineering vocabulary.

**Why this priority**: Fake status and filler destroy trust faster than any visual flaw can earn it back.

**Independent Test**: Walk every screen as an Owner and an Agent; confirm no item in the Removal List appears and every visible control does something.

**Acceptance Scenarios**:

1. **Given** a new workspace, **When** the Owner opens the overview, **Then** they see one clear heading, their next action, and a setup list, with no metrics and no AI status.
2. **Given** any screen, **When** read by a non-technical owner, **Then** no text mentions tenants, isolation, grounding, slugs, or environment variables.
3. **Given** an Agent, **When** they open the overview, **Then** they see no step or action they lack permission to perform.

### User Story 2 - An Interface That Responds (Priority: P1)

Every control acknowledges the user: hover on pointer devices, a press response on all devices, vibration where the device supports it, and clear success or failure feedback.

**Why this priority**: Immediate response is what makes software feel solid.

**Independent Test**: Hover and press each control on desktop, repeat on an Android phone, then repeat with reduced motion enabled.

**Acceptance Scenarios**:

1. **Given** a pointer device, **When** a control is hovered, **Then** its surface and icon respond within 200ms.
2. **Given** an Android device, **When** a user completes or fails an action, **Then** they feel a distinct success or error vibration.
3. **Given** reduced motion is enabled, **When** the user interacts, **Then** movement is removed, looping animation stops, and no vibration fires, with all state still visible.
4. **Given** a device without vibration, **When** a user acts, **Then** nothing fails and visual feedback still appears.

### User Story 3 - A Living Brand Mark and One Icon Language (Priority: P2)

The Repix mark assembles on load, reacts to hover, drifts gently on the brand panel, and is the loading indicator during session start. All interface icons come from one family.

**Independent Test**: Load sign-in and the app shell; confirm logo behavior; confirm the previous icon library is gone from the dependency list and source.

**Acceptance Scenarios**:

1. **Given** the session is loading, **When** the bootstrap screen shows, **Then** the mark's pixels assemble repeatedly until loading ends.
2. **Given** an Arabic session, **When** directional icons render, **Then** they mirror while the logo does not.

### User Story 4 - Safer, Clearer Controls (Priority: P2)

Dropdowns behave consistently across platforms, removing a teammate asks for confirmation, and loading looks like the content that is coming.

**Acceptance Scenarios**:

1. **Given** an Owner clicks Remove on a member, **When** the dialog opens, **Then** nothing changes until they confirm, and Cancel or Escape leaves the member in place.
2. **Given** a dropdown, **When** used by keyboard only, **Then** arrows, Home, End, typeahead, Enter, and Escape all work.
3. **Given** the team page is loading, **When** data is pending, **Then** skeleton rows match the final layout and the loading state is announced.

### Edge Cases

- Long workspace names and Arabic text truncate instead of breaking a 320px layout.
- A role filter with no matches shows an explanation, not a blank card.
- A browser without native modal dialog support still shows the confirmation.
- Touch devices must not show stuck hover states.

## Requirements _(mandatory)_

### Removal List

- **FR-001**: The system MUST remove from the overview: stat cards with placeholder zeros, the channel chips, slug and timezone tiles, and the decorative dual highlight card.
- **FR-002**: The system MUST remove from the shell: the AI status capsule, the "tenant-isolated session" panel, and navigation items for unbuilt features.
- **FR-003**: The system MUST remove from authentication screens: the fabricated conversation carousel, slide counters and arrows, feature pillars, decorative contour lines, eyebrow badges, the step indicator, preview cards under the sign-in button, the verified-identity footer, and the colored period after headings.
- **FR-004**: The system MUST remove from the team page: the role legend cards, the decorative avatar strip with its non-functional add slot, and decorative icon tiles.
- **FR-005**: The workspace URL field and its preview of an unconfirmed domain MUST be removed from workspace creation; the system generates the identifier.
- **FR-006**: Copy MUST be rewritten in Arabic and English to remove internal vocabulary and any claim that a feature is live when it is not. A sign-in configuration failure MUST NOT show server setup instructions.
- **FR-007**: Invitation copy MUST state that the user shares a link, because invitation email delivery is not live.
- **FR-008**: Dead UI code and unused messages for removed items MUST be deleted.

### Experience

- **FR-009**: Every screen MUST have one clear lead element and MUST NOT use groups of equal decorative cards.
- **FR-010**: All interface icons MUST come from `@solar-icons/react`, and the previous icon library MUST be removed.
- **FR-011**: The logo MUST support entrance, hover, idle, and looping-assembly animation using vector artwork only.
- **FR-012**: Interactive controls MUST provide hover (pointer devices only), press, focus, disabled, and where relevant loading and selected states.
- **FR-013**: Actions MUST trigger vibration on supporting devices, with distinct patterns for tap, selection, success, warning, and error, and MUST fail silently elsewhere.
- **FR-014**: Reduced-motion preference MUST disable movement, looping animation, and vibration.
- **FR-015**: Native dropdowns MUST be replaced with a consistent listbox with full keyboard support.
- **FR-016**: Removing a member MUST require confirmation.
- **FR-017**: Colors MUST come only from existing tokens, and all new text MUST exist in Arabic and English with correct RTL layout.
- **FR-018**: Layouts MUST work without horizontal overflow from 320px upward.

## Success Criteria _(mandatory)_

- **SC-001**: 0 items from the Removal List appear on any screen in either language.
- **SC-002**: 100% of existing workflows remain available: sign-in, create workspace, switch workspace, invite, revoke, change role, remove member, accept invitation.
- **SC-003**: 100% of interactive controls respond visibly to press on touch and pointer devices.
- **SC-004**: With reduced motion enabled, no element moves or loops continuously and no vibration fires.
- **SC-005**: No screen overflows horizontally at 320px in Arabic or English, light or dark.
- **SC-006**: Automated accessibility checks report no critical violations on rendered screens.

## Assumptions

- This feature changes presentation only: no API, contract, or database changes.
- iPhone vibration is excluded: the only known technique relies on undocumented browser behavior.
- `004-business-profile` will replace the overview setup list with its data-driven checklist.

## Addendum (2026-11-01)

- **FR-019**: Below the desktop breakpoint, side navigation MUST become a hamburger drawer that opens from the inline-start edge and closes on Escape, backdrop, navigation, or widening the window. Below the small breakpoint, theme, language, and sign out move into the drawer.
- **FR-020**: The logo MUST render crisply on standard-density displays and remain visible in dark mode.
