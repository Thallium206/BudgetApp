# Changelog

All notable changes to BudgetApp are documented in this file.

## 1.0.0 - 2026-08-03

### Added

- Modular overview, graph, import, settings, and user-data features.
- CSV and PDF transaction imports with review, duplicate detection, and reusable classification.
- Configurable category, subcategory, and tag reminder frequencies.
- Configurable reminder lead times, monitoring thresholds, exclusions, and balance alerts.
- Amount-aware transaction searches supporting decimal commas and decimal points.
- Portable, self-contained HTML release generation with an initial `.dodo` backup,
  checksums, usage instructions, and third-party licenses.

### Changed

- Transaction editing now collapses and clears the selection after a successful save.
- Spreadsheet import/export uses the security-patched SheetJS 0.20.3 release.
- Application state and backup validation preserve backward compatibility with older data files.

### Security

- Private datasets, generated releases, local backups, and raw transaction exports are excluded
  from version control.
- SheetJS is vendored from the official distribution for reproducible patched builds.
