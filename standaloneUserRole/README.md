# standaloneUserRole

Self-contained Angular component (signals + `@if/@for` control flow, so **Angular 17+**) that lists users and manages their roles in a pop-up, and syncs users from the dashboard.

Plain HTML/CSS with `ngModel` (template-driven). Only the three dropdowns use Angular Material (`mat-select`). No CDN, no icon library, no global CSS: works offline.

## Files
| File | What |
|---|---|
| `user-roles.component.ts / .html / .css` | the screen: users table, filter, search, refresh, pagination, roles pop-up, sync result pop-up |
| `user-roles.service.ts` | all HTTP calls + the settings (`API_URL`, `APP_ID`, `SYNC_*`) |
| `user-roles.model.ts` | types (`RoleRow` uses `id`, `UserRow`, `SyncResult`) |
| `backend/AdminController.cs` | REFERENCE C# admin controller: roles, users, add/remove role, sync (not compiled here) |
| `backend/appsettings.sample.json` | the two settings to add: `ApiBackendPath` (dashboard API address) and `DashboardAppId` (GUID) |

## Put it in the other app
1. Copy the 5 front-end files into `src/app/user-roles/` (keep them together).
2. In `app.config.ts` make sure you have:
   - `provideHttpClient()` (plus your token interceptor if the app has one)
   - `provideAnimationsAsync()` (or `provideAnimations()`): needed by the Material dropdowns
3. `@angular/material` must be installed with a theme loaded.
4. Edit `user-roles.service.ts`:
   - `API_URL` - the API address, e.g. `http://localhost:5080/api`
   - `SYNC_PATH` - keep `'/admin/users/sync'` (your backend's sync; the backend calls the dashboard)
   - `SYNC_METHOD` - keep `'POST'`
   - `APP_ID` is not used by the page any more (the GUID is `DashboardAppId` in the backend appsettings.json)
5. Show it: add a route that loads `UserRolesAdminComponent`, or use `<app-user-roles-admin />` in a template.
6. Layout: the component fills `calc(100vh - 120px)`. Change with `--ur-height` on a parent, or edit `:host` in the CSS. If it sits in a container with a `max-height` (e.g. `.table-scroll`), raise or remove it.

## Backend the page needs (see `backend/AdminController.cs`)
| Call | Answer / body |
|---|---|
| `GET {API_URL}/admin/roles` | `[{ id, name }]` (optional `nameAr`) |
| `GET {API_URL}/admin/users?search=` | `[{ userId, fullName, email, externalId, isActive, roleIds: number[] }]` - include inactive users |
| `PUT {API_URL}/admin/users/{userId}/roles/{roleId}` | add one role |
| `DELETE {API_URL}/admin/users/{userId}/roles/{roleId}` | remove one role |
| `POST {API_URL}/admin/users/sync` (set `SYNC_PATH = '/admin/users/sync'`, `SYNC_METHOD = 'POST'`) | the sync, answers `{ added: [], updated: [], deactivated: [] }` (each `{ fullName, email }`) |

Sync rules: users found in the dashboard -> `IsActive = true` (insert new / update changed); users NOT found -> `IsActive = false`. The page shows the result in a pop-up (new / updated / deactivated).

Tables: `Users`, `Roles`, `UserRoles` (a user can have many roles).

## Auth / CORS
- Token login: add the token in an HTTP interceptor.
- Cookie login on another origin: add `withCredentials: true` to the calls in the service, and allow credentials + that origin in the API's CORS settings.

## Look
White theme, black table header, light red / light green action buttons, green key button (`btn btn-outline-success key-btn`). Colours are plain values in `user-roles.component.css` (later blocks override earlier ones).
