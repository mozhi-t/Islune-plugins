# 官方插件发布资料

正式批次在 `releases/YYYY-MM-DD/manifest.json` 记录本批变更，在根目录的 `official-plugins.json` 更新版本。GitHub Actions 根据日期清单生成分插件的中英文发布说明，并将签名清单、官方表及插件包放入 Release 草稿。

- [提交到 Git 的日期清单样例](2026-12-13-example/manifest.json)
- [同批官方插件表样例](2026-12-13-example/official-plugins.json)
- [GitHub Release 附件清单样例](2026-12-13-example/attachment-manifest.example.json)
- [中英文发布页样例](RELEASE.example.md)

样例目录带有 `-example` 后缀，版本和包校验数据仅用于审阅。示例同时展示了如何升级有变更的插件和复用其余插件包。实际发布步骤见 [打包与发布说明](../docs/releasing.md)。
