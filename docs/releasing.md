# 官方插件打包与发布

## 插件目录

- 根目录的 [official-plugins.json](../official-plugins.json) 由维护者编辑。每个插件记录 ID、中英文名称、版本、描述和最低宿主版本。最低版本 `0.0.0` 允许所有宿主版本。
- 根目录的 [third-party-plugins.json](../third-party-plugins.json) 由维护者在审核后更新。作者在 GitHub Issues 选择「第三方插件提交」，填写名称、仓库、版本检测源、下载源和描述。目录条目使用 `name`、`repositoryUrl`、`versionCheckSource`、`downloadSource` 和 `description`，来源地址使用 HTTPS。
- CI 以只读权限运行构建和签名，逐字节复制已提交的官方插件表。草稿任务将附件中的官方表与仓库原件核对，再上传附件。

## 提交批次

1. 在普通开发提交中完成代码和验证。需要更新的插件在对应目录的 `manifest.json` 和 `package.json` 同步升版。首次发布可使用已有版本，并将所有官方插件都列入清单。
2. 在发版分支建立 `releases/YYYY-MM-DD/manifest.json`。参考 [清单样例](../releases/2026-12-13-example/manifest.json)，为本批变更的插件分别填写简体中文和英文的 `added`、`fixed`、`other`。每种语言至少有一条说明。
3. 编辑根目录的官方插件表，将 `releaseTag` 指向 `plugins-YYYY-MM-DD`，同步所列插件的版本和清单中的 `systemVersion`。旧包首次迁移到 Islune Plugin System 1.0 时，允许保留插件版本，并在该批次为它增加 `"systemVersion": "1.0"`。迁移也必须列入日期清单、重新构建和签名。已迁移的插件下次发布改动时仍需升版。其余插件的版本和系统声明保持原值。
4. 发版分支先同步到最新的 `main`。最后一笔发版提交只添加日期清单并修改官方插件表。为该提交打上 `plugins-YYYY-MM-DD` tag，推送 `release/` 分支及 tag，提交标题为 `repo(releases): plugins-YYYY-MM-DD` 的 PR 至 `main`。日期必须晚于上一批，tag 必须指向 PR 的最后提交。
5. PR 校验通过并合并后，Actions 构建本批清单中的插件。签名步骤从 `plugin-release` 环境的 `ISLUNE_PLUGIN_SIGNING_KEY` 读取 Ed25519 PEM 私钥。环境只开放给 `main`，配套公钥须与桌面端信任的公钥一致。
6. CI 从上一个已公开的正式批次读取签名清单，按包的版本、系统声明、大小和 SHA-256 验证并复用本批未改动的插件。随后签名本批清单，核对附件并创建 GitHub Release 草稿。草稿包含 `manifest.json`、`manifest.json.sig`、根目录官方表的原样副本和清单中的全部插件包。
7. 核对草稿后手动发布为最新正式 Release。桌面端读取该发布的清单和官方插件表，先验签和比对官方表哈希，再比较本机版本与最低宿主版本。

## 仓库配置

将工作流合入默认分支后，启用 `main` 的 PR 合并保护，要求 `Plugin Release PR` 校验通过并禁止绕过。维护者在 GitHub 创建 `plugin-release` 环境，将签名私钥添加为该环境的 Secret。桌面构建依赖一个已公开的插件批次，通过主仓库变量 `ISLUNE_OFFICIAL_PLUGIN_TAG` 指向该批次。

[发布页样例](../releases/RELEASE.example.md)与 [CI 附件清单样例](../releases/2026-12-13-example/attachment-manifest.example.json)用于核对内容和格式。样例中的包大小和插件包 SHA-256 是演示数据。
