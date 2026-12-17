# Mobile UI tests

Checks that overlays (modals, tooltips, toolbar popups, flyouts) stay inside a phone screen:
in the viewport (or scrolling inside themselves), no sideways page scroll, exit controls tappable.

Run against a live instance (frontend dev server + backend):

    npm run test:mobile                      # BASE_URL defaults to http://localhost:4200
    npx playwright install chromium webkit   # once

Projects: `pixel-7` (Chromium), `iphone-13` (WebKit), `narrow-360` (Chromium, 360x640).

## Accounts and data

- `auth.setup.ts` registers a new plain member on every run (random name and password).
- Admin-only overlays need `E2E_ADMIN_USER` and `E2E_ADMIN_PASSWORD`; otherwise they are skipped.
- Overlays on existing records need ids, else skipped:
  `E2E_EPISODE_TOPIC_ID` (a scene's topic id), `E2E_FACTION_ID`, `E2E_CHRONOLOGY_ID`.
- Character page layout tests need `E2E_CHARACTER_ID` and `E2E_CHARACTER_TOPIC_ID` (that character's sheet
  topic, with at least one post); a character with an avatar and scenes exercises every check.
- Reaction tests need `E2E_TOPIC_ID`: a topic the test user can read, with a post by someone else
  and at least 28 active reactions (each phone and test uses its own reactions; all are removed afterwards). The
  reaction tests of the three phones run one at a time (a lock in `test-results/`), the rest stays parallel.

## Rules

- Every new or changed modal, tooltip, popover, dropdown, flyout or other overlapping block gets a case here.
- Use the helpers in `helpers/viewport.ts`; do not measure boxes by hand in a spec.
- Overlays that are known to be broken on mobile are marked `test.fail()` with a comment naming the
  problem; remove the mark in the change that fixes the layout (Playwright then reports it as passing).

## Readability check (not a test)

`readability/capture.mjs` renders whole pages on the same three phones and records screenshots and layout
metrics (overflow, cut-off text, narrow columns, text sizes, tap targets) for the `mobile-readability` agent
(`agents/mobile-readability.md` in the `claude` repo), which judges each page as readable or needing mobile adaptation.
Run it directly with `node tests/mobile/readability/capture.mjs --out <dir> name=/route ...`; output goes
under `test-results/`. It does not run with `npm run test:mobile`.
