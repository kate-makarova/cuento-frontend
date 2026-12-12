# Custom Templates

Forum admins can replace the HTML template of specific Angular components from the admin panel (Admin → Custom Templates). The replacement is compiled **in the visitor's browser**, so publishing needs no build or deploy, and the templates live only in the forum's database.

## How it works

1. **Save** stores a version in the `custom_templates` table. The admin editor first compiles the template in the browser (`ComponentTemplateService.findError`) and refuses to save one with a syntax error. Saving over the published version creates a new version: the live site only changes on publish.
2. **Publish** marks one version active (`is_active`, in a transaction) and clears the backend's cached script. **Unpublish** reverts the component to its default.
3. `index.html` loads `<script defer src="/api/frontend-templates/runtime.js">` (public endpoint). It sets `window.__cuentoRuntimeTemplates = { "<key>": "<template html>", ... }` with the published templates. It is cached for 60 s and then revalidated in the background (`stale-while-revalidate`), so a returning visitor may see the previous template for one more page load.
4. `main.ts` reads that object. When it is empty nothing else happens. Otherwise it loads `@angular/compiler` (a lazy chunk, ~140 KB gzipped) and compiles the header before bootstrap (it is on every page); the other components compile the first time they render.
5. A custom template is compiled as a **subclass of the default component** with the same selector and `imports`, so it has exactly the default component's properties, methods, inputs and outputs. If it fails to compile, the default renders and an error is logged.
6. Call sites render components through slots: `<ng-container appEpisodeHeader [episode]="..." (statusChanged)="...">` (components with inputs/outputs) or `<ng-container *ngComponentOutlet="headerComponent" />` (header, footer statistics). The slot creates the default or the custom component in its place, so the DOM is the same as before.

The default templates ship with the build under `/template-defaults/<key>/<key>.component.html` (see `angular.json` assets); the admin editor loads them from there. `ng serve` loads `runtime.js` through the dev proxy, so custom templates published on the local backend show up in development too.

Code: `src/app/runtime-templates/runtime-templates.ts` (frontend), `cuento-backend/src/Services/frontend_templates.go` (registry, publish, script cache).

### Things to know when writing a template

- Only syntax errors are caught when saving. Mistakes such as calling a method the component does not have surface only when the component renders.
- An unclosed `{{` is not an error in Angular: it renders as literal text.
- The backend sanitizes templates on save (e.g. `data-*` attributes are removed, links get `rel="nofollow"`).
- Text inside `i18n="@@id"` blocks is translated by its id. If you change the placeholders (`{{ }}`) inside such a block, other languages silently fall back to your text.

## Available custom templates

### Header (`header`)

Replaces `header.component.html`. The template belongs to `HeaderComponent` and has access to all its public properties:

| Binding | Type | Description |
|---|---|---|
| `title()` | `Signal<string>` | Site name from board settings |
| `currentUser()` | `Signal<User \| null>` | Logged-in user |
| `authService.isAuthenticated()` | `Signal<boolean>` | Auth state |
| `headerPanelHtml()` | `Signal<SafeHtml>` | Backend-rendered HTML panel (widgets, etc.) |
| `navlinksAfterHeader()` | `Signal<boolean>` | Whether navlinks appear below the header panel |

Available directives and child components that must be declared in `HeaderComponent.imports`:
- `app-navlinks` / `app-ulinks` — navigation and user links panels
- `app-notifications` — unread notification badges (authenticated users only)
- `appRouterLinks` — converts plain `<a href>` links inside `[innerHTML]` blocks to Angular router navigation

The `#header-widget-panel` element with `[innerHTML]="headerPanelHtml()"` and `appRouterLinks` is the standard container for the backend-rendered widget panel. Keep this element in the custom template so widgets and panel reloads work correctly.

### Category (`category`)

Replaces `category.component.html`. The template belongs to `CategoryComponent` and receives the category data via an `@Input`:

| Binding | Type | Description |
|---|---|---|
| `category` | `Category` | The category object with `.name` and `.subforums[]` |
| `category.subforums[].id` | `number` | Subforum ID (used for router links) |
| `category.subforums[].name` | `string` | Display name |
| `category.subforums[].description_html` | `string \| null` | Rich HTML description |
| `category.subforums[].topic_number` | `number` | Topic count |
| `category.subforums[].post_number` | `number` | Post count |
| `category.subforums[].has_new_messages` | `boolean` | Unread indicator |
| `category.subforums[].last_post_*` | various | Last post metadata |
| `category.subforums[].show_last_topic` | `boolean` | Whether to link last topic or last post |


### Footer statistics (`footer-statistics`)

Replaces `footer-statistics.component.html`. The template belongs to `FooterStatisticsComponent` and has access to:

| Binding | Type | Description |
|---|---|---|
| `board()` | `Signal<Board>` | Full board settings object (stats counts, newest user, etc.) |
| `activeUsers()` | `Signal<UserShort[]>` | Users currently online |
| `activeGuests()` | `Signal<number>` | Guest count currently online |
| `recentUsers()` | `Signal<{id, username}[]>` | Users active in the last 24 h |
| `recentCharacters()` | `Signal<{id, name}[]>` | Characters active in the last 24 h |
| `recentMode()` | `Signal<'users' \| 'characters'>` | Which recent list is displayed |
| `setRecentMode(m)` | method | Switches `recentMode` |
| `authService.isAuthenticated()` | `Signal<boolean>` | Auth state |

Available imports declared in `FooterStatisticsComponent`: `RouterLink`.

### Episode header (`episode-header`)

Replaces `episode-header.component.html`. The template belongs to `EpisodeHeaderComponent` and has access to:

| Binding | Type | Description |
|---|---|---|
| `episode` | `Episode \| null` | The episode object; template should guard with `@if (episode != null)` |
| `episode.name` | `string` | Episode title |
| `episode.episode_status` | `number` | `0` = active, `1` = inactive |
| `episode.open_to_everyone` | `boolean` | Whether the episode is open to any character |
| `episode.characters` | `{id, name}[]` | Participating characters |
| `episode.masks` | `{id, mask_name, user_name}[]` | Masks (anonymous participants) |
| `episode.rating_set` | `boolean` | Whether a content rating is assigned |
| `episode.rating_language` | `number` | Language rating value |
| `episode.rating_violence` | `number` | Violence rating value |
| `episode.rating_sex` | `number` | Sex rating value |
| `ratingBadge` | `string \| null` | Pre-formatted rating string e.g. `L1V2S0`; `null` if no rating set |
| `customFields` | `{fieldMachineName, fieldName, fieldValue, type}[]` | Processed custom fields, sorted by order |
| `getField(machineName)` | method | Returns a single custom field by machine name, or `undefined`. Use with `@if (getField('x'); as field)` to conditionally render a specific field. |

Available imports declared in `EpisodeHeaderComponent`: `RouterLink`, `FieldDisplayComponent` (`app-field-display`), `CroppedImageFieldComponent`, `EpisodeActionsModalComponent`.

### Wanted character card (`wanted-character-card`)

Replaces `wanted-character-card.component.html`. The template belongs to `WantedCharacterCardComponent` and renders a single card in the wanted character list card view. Has access to:

| Binding | Type | Description |
|---|---|---|
| `wantedCharacter` | `WantedCharacter` | The wanted character data object |
| `wantedCharacter.name` | `string` | Character name |
| `wantedCharacter.topic_id` | `number` | Topic ID (used for `/viewtopic` links) |
| `wantedCharacter.factions` | `Faction[] \| null` | Faction memberships |
| `wantedCharacter.relations` | `CharacterShort[] \| undefined` | Related characters |
| `wantedCharacter.claim_record` | `ClaimRecord \| null` | Active claim record, if any |
| `wantedCharacter.user_info` | `UserInfo \| null \| undefined` | Player info block |
| `expanded` | `boolean` | Whether the card is in expanded state |
| `canRevoke` | `boolean` | Whether the current user can revoke the claim |
| `isAuthenticated` | `boolean` | Whether a user is logged in |
| `fields` | `WantedCharacterCardField[]` | Processed custom fields, sorted by order |
| `factionsString` | `string` | Comma-joined faction names |
| `getField(machineName)` | method | Returns a single custom field by machine name, or `undefined` |
| `(expand)` | output | Emit to expand the card |
| `(collapse)` | output | Emit to collapse the card |
| `(claim)` | output | Emit to claim the wanted character |
| `(revoke)` | output | Emit to revoke the active claim |

Available imports declared in `WantedCharacterCardComponent`: `RouterLink`, `FieldDisplayComponent` (`app-field-display`), `UserInfoComponent` (`app-user-info`).

### Character header (`character-sheet-header`)

Replaces `character-sheet-header.component.html`. The template belongs to `CharacterSheetHeaderComponent` and has access to:

| Binding | Type | Description |
|---|---|---|
| `character` | `Character \| null` | The character object; template should guard with `@if (character != null)` |
| `character.name` | `string` | Character name |
| `character.avatar` | `string \| null` | Avatar URL |
| `character.character_status` | `number` | `0` = active, `1` = inactive, `2` = pending, `3` = declined |
| `character.factions` | `Faction[] \| null` | Faction memberships |
| `character.topic_id` | `number` | ID of the character's topic |
| `character.total_episodes` | `number` | Total episode count |
| `customFields` | `{fieldMachineName, fieldName, fieldValue, type}[]` | Processed custom fields, sorted by order |
| `getField(machineName)` | method | Returns a single custom field by machine name, or `undefined` |
| `factionsHeader` | `string` | Label for the factions block (from faction setting name, or `'Factions'`) |
| `canSeeAdminBlock()` | `Signal<boolean>` | Whether the current user can see admin action buttons |
| `hasPendingFactions` | `boolean` | Whether any faction is still pending approval |
| `acceptCharacter()` | method | Admin: accept a pending character |
| `declineCharacter()` | method | Admin: decline a pending character |
| `activateCharacter()` | method | Admin: activate an inactive character |
| `deactivateCharacter()` | method | Admin: deactivate an active character |
| `moveToPending()` | method | Admin: move character back to pending |

Available imports declared in `CharacterSheetHeaderComponent`: `RouterLink`, `FieldDisplayComponent` (`app-field-display`).

### Wanted character header (`wanted-character-header`)

Replaces `wanted-character-header.component.html`. The template belongs to `WantedCharacterHeaderComponent` and has access to:

| Binding | Type | Description |
|---|---|---|
| `wantedCharacter` | `WantedCharacter \| null` | The wanted character object; template should guard with `@if (wantedCharacter != null)` |
| `wantedCharacter.name` | `string` | Character name |
| `wantedCharacter.wanted_character_status` | `number \| undefined` | `0` = active, `1` = inactive |
| `wantedCharacter.is_claimed` | `boolean` | Whether permanently claimed |
| `wantedCharacter.active_claim_record` | `string \| null` | Expiration date string if temporarily claimed |
| `wantedCharacter.factions` | `Faction[] \| null` | Faction memberships |
| `wantedCharacter.relations` | `CharacterShort[] \| undefined` | Related characters |
| `wantedCharacter.topic_id` | `number` | ID of the wanted character's topic |
| `customFields` | `{fieldMachineName, fieldName, fieldValue, type}[]` | Processed custom fields, sorted by order |
| `getField(machineName)` | method | Returns a single custom field by machine name, or `undefined` |
| `factionsHeader` | `string` | Label for the factions block (from faction setting name, or `'Factions'`) |

Available imports declared in `WantedCharacterHeaderComponent`: `RouterLink`, `FieldDisplayComponent` (`app-field-display`).

## Adding a new overridable component

1. In the component file, move the decorator's `imports` into an exported `<NAME>_IMPORTS` constant and export a `<NAME>_OVERRIDABLE: OverridableComponent = { key, base, imports }` descriptor. `key` must be the component's directory name.
2. If the component has inputs or outputs, add a slot directive next to it (see `wanted-character-card-slot.directive.ts`) and use it at the call sites; otherwise render it with `NgComponentOutlet` and `overridableComponent(<NAME>_OVERRIDABLE)`.
3. Add the descriptor to `OVERRIDABLE_BY_KEY` in `services/component-template.service.ts` (admin validation) and the component's directory to the `template-defaults` glob in `angular.json`.
4. Add an entry to `Services.FrontendComponents` in the backend (same key) with a description key in the backend locales.
