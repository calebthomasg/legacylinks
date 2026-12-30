# LegacyLink UI consistency audit

Scope: public landing, login, signup, confirmation, password recovery, invite and NFC discovery, signed-in Home, profile/account, journal, family and tree, memories, Family Chat, Trailhead, and admin forms. The dashboard is the visual reference. No new simulator features are in this branch.

## Findings and standards applied
- Typography: DM Sans is the utility/body/control typeface; Newsreader is the editorial H1/H2 and dashboard highlight typeface. Utility conversation headings stay DM Sans. Preserve semantic heading hierarchy.
- Action hierarchy: flat Sky primary with Midnight label; white/Midnight outlined secondary; Coral/Midnight destructive. Remove old uppercase, raised border-bottom CTA styles and adopt stable pill geometry, 44px minimum height, keyboard focus and non-shifting disabled state. Explicitly migrate handwritten text-action buttons throughout the app. Icon-only controls and active states remain semantically distinct.
- Surfaces: use 12px cards, 16px larger panels, 10px fields/menus and 8px icon/media corners. Genuine avatars, badges, marker geometry and defined chat bubbles remain intentionally distinct.
- Forms: flat white, 1px border, focus treatment, consistent file-selector buttons. Preserve the dashboard composer’s approved borderless behavior.
- Logo: use the actual supplied vector wordmark on light surfaces and its white-lettered variant on dark hero backgrounds. Preserve the existing public tagline. Petopia keeps its own color wordmark. Standardize user-visible spelling to LegacyLink.
- Contrast: Midnight text on Sky, Sunshine and Coral is preferred over white on those colors. Preserve Sky active navigation underline while using readable Midnight text. Forest/white and Midnight/white are retained for dark surfaces.
- Specialized UI: do not reformat the hardware simulator, map controls, call controls, custom chat themes, game artwork, or animated reaction paths. Preserve data, routing and interactions.

Verification: source audit, type checking, build and automated dashboard tests. A full signed-in responsive visual regression sweep is still required before production promotion of this branch.
