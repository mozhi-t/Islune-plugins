# 笔记

`database/schema.json` 声明笔记的表、字段和索引。修改这些定义时同步增加 `schemaVersion`。只有兼容旧记录的增量迁移才能沿用原来的 `syncFrom`。

`documents.history` 指定插件选项 `historyEnabled` 和文档字段 `history_enabled`。关闭总开关会隐藏历史入口并暂停所有笔记的快照。总开关重新开启时保留每篇笔记的选择。关闭单篇记录后仍可查看已有版本，还原正文不会生成新的版本。

清单定义功能和数据访问权限。运行 `pnpm plugin build plugins/official/notes` 构建，发布流程见 [批量发布](../../../docs/releasing.md)。
