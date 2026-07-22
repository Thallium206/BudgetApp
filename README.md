# BudgetApp

Local-first personal finance dashboard built with React and TypeScript.

## Privacy

Transactions, accounts, categories, tags, and classification history are stored in the browser through `src/modules/userData`. They are not committed to Git.

Use **Import/export → Private backup** to export all private data as one `.budgetapp.json` file. The same panel restores that file. Local source backups belong in `private-data/` or `user-data/`; both directories are ignored by Git.

JSON, CSV, and XLSX exports share the same private-data bundle. CSV and XLSX include accounts, initial balances, transactions, categories, tags, classification memory, and balance checks. Their `Private data` view mirrors every JSON leaf so new backup fields remain exportable by default.

The repository only contains a small anonymous demo dataset.

## Commands

```bash
pnpm install
pnpm test
pnpm build
pnpm dev
```

## Structure

- `src/domain`: pure budget, reporting, filtering, and export logic.
- `src/modules/demo`: anonymous fallback data.
- `src/modules/userData`: private persistence and complete backup import/export.
- `src/App.tsx`: application views and state coordination.
