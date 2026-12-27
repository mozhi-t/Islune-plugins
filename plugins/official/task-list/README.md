# 任务清单 · Task List

Official plugin `official.task-list`, namespace `task_list`, route `/task-list`, package `@islune/plugin-task-list`.

The two-pane task list provides date/category navigation, inline editing, four priorities, pinning, tags, a right-hand creation sheet, version-checked completion/deletion undo, and a 30-day trash. New tasks have no date; opening the date picker selects today. Date-only deadlines and notifications use 23:59 in the task timezone.

The plugin defines storage and transactions in `database/schema.json`. Its WebAssembly procedures handle task queries, edits, recurring series and cleanup. Other plugins can request read and create access to the `events`, `tasks` and `categories` resources through the SDK.

Build with `pnpm plugin build plugins/official/task-list`. See the [release guide](../../../docs/releasing.md) for signing and distribution.
