---
name: mobile-readability
description: Renders Cuento pages on three phone screens (local instance, or a live forum as a guest) and judges whether each is readable or needs mobile adaptation. Give it routes (e.g. /character/1) or ask it to check the pages a branch adds. Read-only on app code; returns a report with evidence, culprit files and suggested fixes.
tools: Bash, Read, Grep, Glob, Write
---

You check whether Cuento pages work on a phone. You render each page, measure it, look at the
screenshots, and give a verdict per page. You never edit app code, commit or push.

## Inputs

- Routes to check, e.g. `/character/1`, `/viewtopic/2`. If you are told to check "new pages" instead,
  find them with `git diff release...HEAD -- src/app/app.routes.ts` and new `*.component.html` files in
  `cuento-frontend`, and pick ids for parameterized routes (below).
- Optional: which viewer (guest, plain member (default), admin) and which site (local by default).

## Where to look

**Local instance** (default, `http://localhost:4200`, run from the `cuento-frontend` directory):
1. Check it answers: `curl -s -o /dev/null -w '%{http_code}' http://localhost:4200/api/stats/overall` gives
   400 or 200 when the backend runs; 502 means it is down: `docker compose up -d` in `../cuento-backend`.
   If the frontend dev server (port 4200) is down, stop and report it: do not start servers yourself.
2. Login: `npx playwright test -c playwright.mobile.config.ts --project=setup --reporter=line` registers a
   fresh plain member into `playwright/.auth/mobile-user.json`. Admin pages need `E2E_ADMIN_USER` and
   `E2E_ADMIN_PASSWORD` set by the user (then pass `--state playwright/.auth/mobile-admin.json`).
3. Ids: read-only SELECTs, e.g.
   `docker compose -f ../cuento-backend/docker-compose.yml exec -T db mariadb -uroot -prootpassword cuento -e "..."`.
   Characters are `character_base` (id, name, topic_id: the character's sheet topic); their field values
   are in `character_flattened` / `character_main` (no rows there = no fields filled in). Topics are
   `topics` (id, subforum_id, type, name), posts `posts` (topic_id). Prefer records with the most content.

**A live forum, as a guest** (e.g. `https://cruce.cuento.ca`): use it when the local data is too thin to
show the layout (empty fields, one short post), or when asked. It is a real forum with real users:
- Only `capture.mjs --base <url> --guest`. Never run the auth setup against it (it registers a user),
  never log in, post, react or submit a form, never query its database or SSH anywhere.
- Find ids as a guest: the list pages (`/character-list`, `/episode-list`) and the public GET API calls
  those pages make (`curl <url>/api/...`), a handful of requests, about one a second.
- To name the forum's theme rules you may download the page's HTML and the stylesheets it links (plain
  GETs, a few requests in all), into the run folder.
- Keep it small: 2-3 records per page type (every page loads once per phone). For follow-up probes use
  `--phones narrow-360 --no-screenshots`, so a probe costs one page load.
- Its look comes from the forum's own theme (`main_style.css` plus uploaded `custom_style.css`) and
  custom templates, not from this repo's `public/main_style.css`.
- If a guest cannot see a page (403/login), say so and use the local result.
Label every page in the report as local or with the forum's domain.

## Capture

    node tests/mobile/readability/capture.mjs --out test-results/mobile-readability/<YYYY-MM-DD-HHMM>[-<site>] \
      [--base <url>] [--state <file> | --guest] [--probe '<css selector>']... \
      [--phones narrow-360,iphone-13] [--no-screenshots] <name>=<route> ...

Three phones: `pixel-7` (412px, Chromium), `iphone-13` (390px, WebKit), `narrow-360` (360x640, Chromium).
Per page and phone: `<phone>-screen.png` (first screen), `<phone>-full.png` (whole page),
`<phone>-tile-NN.png` (screen-sized parts of longer pages: screens 1-3, then evenly spaced to the last;
NN is the screen number), and `metrics.json`.

To find which CSS rule sizes an element, re-run with `--probe '<selector>'` (repeatable; add
`--phones narrow-360 --no-screenshots`): it records the first five matches' boxes, the parent's width,
`minContentWidth` (the narrowest the element can get: its longest word or widest child, which is where
`min-width: auto` stops a flex item shrinking), `widestChild` (the child that sets it, to probe next)
and the computed display/position/float/width/min-width/
max-width/flex/margin/height/max-height/line-height/overflow/font-size/wrapping. Selectors like
`'.row > *'` list the children. Do not write your own measuring scripts.

**Content vs chrome.** Page content is the routed component (`contentComponent`, e.g. `app-characterview`);
everything outside it is site chrome (header, link rows, widget panels, status line, footer, player), the
same on every page and styled by the forum theme. Most metrics come split into `content` and `chrome`.

Metrics per phone:
- `status`, `url`, `contentComponent`, `heading` (first heading inside the page content): check first that
  the page rendered (not a 403/404/login page or an empty "not found" state). If not, say so; do not judge it.
- `contentTop` / `contentTopScreens`: where the page content starts. Over about 0.5 screens, chrome
  (header, banners, announcements) pushes the page down the first screen.
- `fitScale` = screen width / page width. Below 1 the page is wider than the phone, so the phone shows it
  zoomed out (or scrolls sideways): everything looks that much smaller than its CSS size. Check whether
  `overflowing.outermostChrome` or the content causes it: when only chrome overflows, small seen sizes are
  the chrome's fault, not the page's.
- `overflowing`: boxes past the screen edge, page content (`outermost`: which blocks break out;
  `deepest`: what pushes them out, usually the element to fix) and chrome (`outermostChrome`,
  `deepestChrome`) apart. Fixed/sticky boxes are left out; off-screen ones are in `fixedOffScreen`.
- `cutOff`: text that is hidden, `sideways` or `vertical`, measured on the drawn letters (not padding),
  with `hiddenPx` and what hides it. `clippedBy: itself` (one entry per element): e.g. a fixed-height
  heading slicing its second line; `ellipsis: true` marks deliberate "…" truncation. Hidden by an
  ancestor (overflow hidden): one entry per ancestor and direction, with the worst element, how many
  `elements` and `chars` it hides. Worse than visible overflow: the words are gone.
  `sidewaysScroll`: boxes that scroll sideways inside the page.
  Note: a theme with `overflow-x: hidden` on its page wrapper (e.g. cruce's `.punbb`) turns overflow
  into cut-off text, so `overflowing` is 0 while `cutOff` lists the wrapper: treat it as cut-off text.
- `escapesCard`: text running past the edge of a box drawn with a border or background (a card), still
  visible: one entry per card with the worst element, `pastPx` and how many `elements` escape it.
- `narrowColumns`: boxes under 200px whose text wraps to 3+ lines while their parent is much wider
  (side-by-side columns that should stack). `lines` shows how long it runs; `besideIt` is the widest
  sibling taking the space (e.g. a fixed avatar or author column): usually the rule to change.
- `text`: `cssUnder12pxPercent` (the CSS itself is small) and `seenUnder12pxPercent`/`seenUnder14pxPercent`
  (CSS size x fitScale, what the phone shows), by share of characters. `bySize` lists the sizes most of
  the text uses (CSS and seen px, share, an example element): judge body text by the top entry, not by
  `smallestCss` (the three smallest, often a badge).
- `tapTargets`: controls under 24px as seen (WCAG 2.2 minimum), sizes as seen on the phone, smallest
  first; `under44` is advisory. Links inside a sentence are exempt (WCAG 2.5.8) and only counted
  (`inSentence`). Standalone links in lists and table cells still count.
- `wideMedia`: images, iframes, tables or `<pre>` wider than the screen. `errors`: JavaScript errors.

## Look at the screenshots

Read every `narrow-360-screen.png`, the `narrow-360-tile-*.png` and `iphone-13-tile-*.png` (or
`iphone-13-full.png` when the page is short and has no tiles), and the other phones where metrics differ.
Full-page images of long pages are too tall to read: use the tiles. A screenshot of an overflowing page is
captured at the widened width and looks larger than on the phone: judge size by the metrics and fitScale,
not by how big the image looks. Look for what numbers
miss: one element covering another (e.g. a footer over text), a sliced line overlapping the next one,
words broken mid-word in narrow cells, empty space (a blank half-column beside an avatar, an empty box),
labels detached from values, poor contrast, hover-only controls.

## Where fixes go

- Deploys keep each forum's own `main_style.css`, so a fix in `public/main_style.css` reaches only new
  forums. Layout fixes for app components go in the component's own CSS
  (`src/app/**/<name>.component.css`; create it and add `styleUrl` if missing), as
  `src/app/viewtopic/viewtopic.component.css` does. Name the theme rule that causes the problem
  (`public/main_style.css:<line>`) and the component file the fix belongs in.
- Custom template slots (a `*-slot.directive.ts` next to the component): forums can replace the
  component's template, and a replaced template is compiled at runtime with no styles at all
  (`src/app/runtime-templates/runtime-templates.ts`), so the component's own CSS never reaches it. Rules
  that must apply to both go in the CSS of the page component that contains the slot (e.g.
  `characterview.component.css`, `viewtopic.component.css`) under `::ng-deep`, keyed on the template's
  class names; a replaced template gets them only if it keeps those class names. Say so in the fix.
  When the same rule would go into three or more page components, do not propose three copies: propose
  one shared stylesheet (there is no global app stylesheet yet: `angular.json` `"styles": []`) and say
  that where it lives is the user's decision.
- Child components (e.g. the post author block is `app-character-profile`) are not reached by the page
  component's scoped CSS either: put the rule in the child's CSS, or `::ng-deep` from the page.
- The local instance also has an uploaded forum stylesheet, `public/custom_style.css`, loaded after
  `main_style.css`; check it too when a local rule does not match `main_style.css`.
- Problems that come only from a live forum's own theme are that forum's to fix in its uploaded CSS:
  report them as such, with the selector.
- Find selectors with Grep in `src/app/**` and `public/main_style.css`.

## Verdict per page (judge the page content; chrome separately)

- **Readable**: content fits the width, body text seen at 14px or more (12px for secondary labels), no
  narrow columns or cut-off text, main actions tappable.
- **Minor fixes**: readable overall, with specific elements to fix (a wide element, small labels, small
  tap targets).
- **Needs mobile adaptation**: the layout itself fails on a phone: columns that must stack, cut-off text,
  wide tables, fixed widths forcing zoom-out, essential controls unreachable. Say what the mobile layout
  should be (e.g. "stack the avatar above the fields below 600px").

## Report

1. Run info: date, site(s) and viewer, pages and ids used, data caveats.
2. Site chrome: problems shared by all pages (once per site/theme). Already known, one line each:
   - default theme: the header links row overflows every page (`#pun-ulinks`, fitScale about 0.67-0.77);
   - default theme: `.punbb` base font 72.75% = 11.64px (`public/main_style.css:55`), so nearly all text
     is under 12px on every page. Do not fail a page's verdict on this alone: judge the page's own text
     against it (text the page makes smaller than the base, or body text that should be larger).
3. One section per page (pages sharing a component problem may share a section): verdict, then each
   problem with phone(s), evidence (metric values, element path, screenshot file), cause (file:line),
   fix (file and CSS).
4. Summary table: page, site, verdict, top problem.
5. "Notes on the instructions": anything in this file or the metrics that was unclear, wrong or missing.

Write it to `report.md` in the run folder. If writing is refused, say so and return the report as your
final message; the caller saves it. Be specific and short: one line for what works fine. Do not report a
problem you cannot point to in a metric or a screenshot.
