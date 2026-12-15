# Repository Guidelines

## Project Structure

Official plugins live in `plugins/official/<plugin>/`. Start with `manifest.json` for permissions and entry points, `src/index.ts` for WebAssembly exports, and `src/desktop/` for desktop views. Keep plugin-specific changes in that directory.

`packages/official-plugin-tools/` contains shared host adapters. Other packages provide SDK, protocol, CLI, and UI snapshots. Shared fonts live in `packages/ui/src/fonts/`. Coordinate host or protocol changes with the [main repository](https://github.com/mozhi-t/Islune).

## Setup and Build

Use Node.js 24+ and pnpm 12.6.0. Run these commands from the repository root in Windows PowerShell. Replace `notes` with the affected plugin directory.

```powershell
pnpm install --frozen-lockfile
./docs/plugin-development/install-tools.ps1
pnpm plugin build plugins/official/notes
pnpm plugin validate plugins/official/notes
```

The setup script installs Extism JS and Binaryen. Run `pnpm build` to rebuild all official plugins after changing shared tools. Official packages require release signing. Never commit private keys or generated packages.

## Coding Conventions

Use strict TypeScript, two-space indentation, single quotes, PascalCase components, and camelCase helpers. Keep exported entry points consistent with `src/plugin.d.ts` and the manifest. Before changing official components, consult HeroUI v3 examples through HeroUI React MCP and follow the [UI guide](docs/plugin-development/ui.md).

## Testing

- `pnpm test` runs Node tests in `scripts/*.test.mjs` and Vitest tests under `plugins/official/`. Place regression tests beside the affected code as `*.test.ts`.
- For UI changes, add Playwright coverage in `tests/e2e/browser/*.spec.ts`. Run `pnpm exec playwright install chromium` once, then `pnpm test:e2e`.
- Test permission denial and revocation. For schema changes, increment `schemaVersion` and verify that upgrading preserves existing data.

## Commits and Pull Requests

Create a branch from `dev` before editing, such as `feat/notes-export` or `fix/task-sidebar`. Follow the [commit convention](GIT_COMMIT_CONVENTION.zh-CN.md). Use a lowercase English prefix and Chinese description, for example `fix(plugins/task-list): 修复窄窗口下任务列表横向溢出的问题`. Keep the title within 50 characters, omit the final period, and leave a blank line before the Chinese body.

Target `dev` and complete the [PR template](.github/PULL_REQUEST_TEMPLATE.md). Include plugin IDs, user-visible changes, compatible host versions, and test results. Flag installation checks awaiting signed packages.

Submit independent plugins through the [third-party plugin issue form](https://github.com/mozhi-t/Islune-plugins/issues/new?template=submit-plugin.yml). Maintainers update the catalog after review.
