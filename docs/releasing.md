# 批量发布

维护者在有足够更新时选择批次日期。添加 `changes/YYYY-MM-DD.json`，只列出有更新的插件。
每个条目填写 `hostVersionRange`，并在 `added`、`fixed`、`other` 中填写至少一条更新。空分类可以省略。发布前由维护者提升本批插件版本。首发批次示例见 `changes/2026-12-30.json`。

```powershell
pnpm release prepare 2026-12-30
```

设置 `ISLUNE_PLUGIN_SIGNING_KEY_FILE` 指向宿主认可的 Ed25519 私钥文件。GitHub Actions 使用受保护的 `plugin-release` 环境中的 `ISLUNE_PLUGIN_SIGNING_KEY` secret。
草稿标题为 **2026-12-30 · Islune 官方插件更新**。正文从第一项插件标题开始，三类条目和清单同时生成。每批上传 `.islune-plugin`、`manifest.json` 和 `manifest.json.sig`。

每个参与本批更新的插件使用一组标题，正文只显示有条目的分类。

```markdown
## <插件名称> v<版本>

### 新增
- <新增能力及其用途>

### 修复
- <已修复的问题及其触发场景>

### 其他
- <兼容性、权限或其他变更>
```

维护者检查草稿中的版本、更新说明和附件后公开发布。发布日期为示例，可换成实际批次日期。
正式发布工作流从 `main` 启动，`dev` 用于构建和验收。
