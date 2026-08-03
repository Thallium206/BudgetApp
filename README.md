# BudgetApp

BudgetApp is a local-first personal finance dashboard built with React and TypeScript.
The distributed application is a single HTML file: it requires no server, installer,
or Windows executable.

## Use the application

Open `web-release/BudgetApp.html` in a modern browser. BudgetApp stores subsequent
changes in the browser's local storage. The **Import/export** screen can create or
restore complete `.dodo` backups at any time.

The canonical private dataset lives in `data/my_budget.dodo`. It is ignored by Git
and embedded into the standalone HTML only during a local build.

## Commands

```bash
pnpm install
pnpm test
pnpm build
pnpm build:web-local
pnpm release
pnpm dev
```

- `pnpm build` validates TypeScript and creates the standard Vite build.
- `pnpm build:web-local` creates the self-contained `web-release/BudgetApp.html`
  and copies the current `.dodo` backup next to it.
- `pnpm release` prepares a complete, portable `Release` folder ready to zip and
  share. It includes the standalone application, the initial data backup, a user
  guide, version information, and SHA-256 checksums.
- `pnpm dev` is intended for development only. The delivered application does not
  use a server.

## Portable release

The generated `Release/BudgetApp.html` contains the application and all runtime
dependencies. Recipients only need a modern browser; Node.js, pnpm, an installer,
and an internet connection are not required. Budget changes remain in each
browser's local storage. Use the application's **Import/export** page to exchange
updated `.dodo` backups between devices.

The `Release`, `web-release`, and `data` folders are intentionally excluded from
Git because they can contain private financial data.

## Source layout

- `src/domain`: framework-independent finance, import, export, matching, and account logic.
- `src/features/graphs`: graph reports, special-category metrics, and graph UI.
- `src/features/imports`: import-review workflow, state models, and UI.
- `src/features/overview`: dashboard, transaction ledger, filtering, and selection rules.
- `src/features/settings`: category, account, alert, and tag management.
- `src/modules/userData`: local persistence and `.dodo` validation.
- `src/shared`: presentation helpers shared by multiple features.
- `web`: standalone web packaging.
- `vendor`: pinned third-party archives used for reproducible, security-patched builds.

Private data, generated builds, backups, and test coverage are excluded from Git.
