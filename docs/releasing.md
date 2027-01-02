# 官方插件打包与发布

## 插件目录

- 根目录的 [official-plugins.json](../official-plugins.json) 由维护者编辑。每个插件记录 ID、中英文名称、版本、描述和最低宿主版本。最低版本 `0.0.0` 允许所有宿主版本。
- 每个插件的 `platforms` 和 `systemVersion` 与包内清单保持一致。省略 `platforms` 表示同时支持桌面和手机。仅桌面可用的插件要在官方表和包内都写 `"platforms": ["desktop"]`。修改所支持的设备时要提高插件版本并重新打包。
- 根目录的 [third-party-plugins.json](../third-party-plugins.json) 由维护者在审核后更新。作者在 GitHub Issues 选择「第三方插件提交」，填写名称、仓库、版本检测源、下载源和描述。目录条目使用 `name`、`repositoryUrl`、`versionCheckSource`、`downloadSource` 和 `description`，来源地址使用 HTTPS。
- CI 以只读权限运行构建和签名，逐字节复制已提交的官方插件表。草稿任务将附件中的官方表与仓库原件核对，再上传附件。

## 数据库兼容性

修改结构前，将上次发布的 `database/schema.json` 原样保存为同目录的 `schema.previous.json`。同一发布批次内保留这份基线。下次发布涉及结构变化时再更新基线。按[迁移指南](plugin-development/migrations.md)追加版本和步骤，保留已发布的迁移历史。

运行 `pnpm plugin check-schema plugins/official/<目录>` 和 `node scripts/check-database-history.mjs <目标分支提交>`。后者需要完整 Git 历史。它逐个验证目标分支历史中的结构（含开发版），并校验基线来自旧版本。可用 `HEAD --json` 导出各插件的历史结构供宿主集成测试使用。再运行 `pnpm build` 和 `pnpm test`，在宿主仓库用编译好的 WASM 测试本地升级、备份恢复与旧设备记录。发布时在官方插件表中指定首个支持该系统版本的客户端版本。

### 首次接入插件系统 1.1

这一批五个插件的包版本均为 `1.1.0`。笔记、任务清单、碎片笔记和订阅管理同时支持桌面与手机。白板在官方表中须保留 `"platforms": ["desktop"]`。支持旧包的客户端可以先升级，待支持插件系统 1.1 的客户端发布后，再更新官方插件表及最低客户端版本。以下版本号指数据库结构。Git 样本范围单独列出，不能用 `syncFrom: 1` 推断存在所有早期版本的安装包。

| 插件 ID                  | 该批次之前的 Git 样本 | 目标 | 升级时要核对的内容                                                                                                    |
| ------------------------ | --------------------- | ---- | --------------------------------------------------------------------------------------------------------------------- |
| `official.task-list`     | 3 到 6                | 7    | `event_id` 和 `legacy_event` 移入宿主恢复区。旧日历任务按记录时区转换到期时间，不覆盖已有日期。已迁移的事件不重复提醒 |
| `official.fragments`     | 4 到 7                | 8    | 缺少文档的旧条目补齐文档并重建标签索引，保留原始标题、链接和附件引用                                                  |
| `official.notes`         | 6 到 10               | 11   | 用旧修订内容回填缺失的 `result_content`，检查新记录的历史设置和派生索引                                               |
| `official.subscriptions` | 1 到 4                | 5    | 已存的自动续订选择保持不变。新记录省略 `auto_renew` 时使用数据库默认值 `0`                                            |
| `official.whiteboard`    | 1 到 3                | 4    | 对照画板元素、版本和资源引用，沿用已有内容                                                                            |

宿主中的 `pnpm test:database:plugins <本仓库目录>` 会执行真实 WASM。另可在宿主设置 `ISLUNE_TEST_PLUGINS` 为此仓库的 `plugins/official` 绝对路径，运行 `pnpm test:database:beta` 验证已发布的内置插件与旧归档。两个命令都可在末尾附加 Android 测试模拟器序列号。

## 提交批次

1. 在普通开发提交中完成代码和验证。需要更新的插件在对应目录的 `manifest.json` 和 `package.json` 同步升版。首次发布可使用已有版本，并将所有官方插件都列入清单。
2. 在发版分支建立 `releases/YYYY-MM-DD/manifest.json`。参考 [清单样例](../releases/2026-12-13-example/manifest.json)，为本批变更的插件分别填写简体中文和英文的 `added`、`fixed`、`other`。每种语言至少有一条说明。
3. 编辑根目录的官方插件表，将 `releaseTag` 指向 `plugins-YYYY-MM-DD`，同步所列插件的版本和清单中的 `systemVersion`。发布清单中的每个插件必须声明受支持的系统版本，并使用高于上次发布的插件版本。其余插件的版本、支持平台和系统声明保持原值。
4. 发版分支先同步到最新的 `main`。最后一笔发版提交只添加日期清单并修改官方插件表。为该提交打上 `plugins-YYYY-MM-DD` tag，推送 `release/` 分支及 tag，提交标题为 `repo(releases): plugins-YYYY-MM-DD` 的 PR 至 `main`。日期必须晚于上一批，tag 必须指向 PR 的最后提交。
5. PR 校验通过并合并后，Actions 构建本批清单中的插件。签名步骤从 `plugin-release` 环境的 `ISLUNE_PLUGIN_SIGNING_KEY` 读取 Ed25519 PEM 私钥。环境只开放给 `main`，配套公钥须与桌面端信任的公钥一致。
6. CI 从上一个已公开的正式批次读取签名清单，按包的版本、支持平台、系统声明、大小和 SHA-256 验证并复用本批未改动的插件。随后签名本批清单，核对附件并创建 GitHub Release 草稿。草稿包含 `manifest.json`、`manifest.json.sig`、根目录官方表的原样副本和清单中的全部插件包。
7. 核对草稿后手动发布为最新正式 Release。桌面端和 Android 读取该发布的清单和官方插件表，先验签和比对官方表哈希，再按设备平台、插件系统版本和最低宿主版本筛选。

## 仓库配置

将工作流合入默认分支后，启用 `main` 的 PR 合并保护，要求 `Plugin Release PR` 校验通过并禁止绕过。维护者在 GitHub 创建 `plugin-release` 环境，将签名私钥添加为该环境的 Secret。桌面应用可独立构建。主仓库设置 `ISLUNE_OFFICIAL_PLUGIN_TAG` 时，桌面发布流程会额外验证该公开批次的签名、系统版本及包摘要。

[发布页样例](../releases/RELEASE.example.md)与 [CI 附件清单样例](../releases/2026-12-13-example/attachment-manifest.example.json)用于核对内容和格式。样例中的包大小和插件包 SHA-256 是演示数据。
