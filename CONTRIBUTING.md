# 为 Islune 插件做贡献

参与前请阅读[插件社区行为准则](CODE_OF_CONDUCT.md)。

## 1. 选择贡献方式

| 目标                                     | 提交方式                                                                                       |
| ---------------------------------------- | ---------------------------------------------------------------------------------------------- |
| 为官方插件新增功能或修复问题             | 修改 [plugins/official](plugins/official) 下的对应插件，向 `dev` 提交 PR。按第 2 至 7 节操作。 |
| 让自己开发的独立插件在官方插件市场中显示 | 发布安装包后，通过 Issue 申请收录。无需向本仓库提交源码 PR。                                   |

### 申请收录第三方插件

1. 按[开发入门](docs/plugin-development/getting-started.md)创建插件，构建并校验安装包。在 Islune 中测试安装、授权和主要功能。
2. 在自己的仓库发布 `.islune-plugin` 安装包，准备可查询当前版本的地址和安装包下载地址。确认这些链接可供其他人访问。
3. 打开插件仓库的 [Issues](https://github.com/mozhi-t/Islune-plugins/issues)，点击 **New issue**，选择「[第三方插件提交](https://github.com/mozhi-t/Islune-plugins/issues/new?template=submit-plugin.yml)」模板。
4. 填写插件名称、仓库地址、版本检测源、插件下载源和插件描述。地址使用 HTTPS，描述中写明用途、所需权限和兼容的主程序版本。
5. 提交 Issue，按审核意见在原帖补充信息。审核通过后，维护者将插件加入[官方插件市场的第三方目录](third-party-plugins.json)。

### 修改官方插件

以下步骤以 Windows PowerShell 为例，除克隆步骤外均在仓库根目录运行。本仓库的 `packages/` 保存构建所需的快照。涉及宿主或协议的改动，请同时关联[主仓库](https://github.com/mozhi-t/Islune/blob/dev/CONTRIBUTING.md)的 PR。

先查找已有 [Issues](https://github.com/mozhi-t/Islune-plugins/issues) 和 [PR](https://github.com/mozhi-t/Islune-plugins/pulls)。报告问题时请提供插件 ID、插件和主程序版本、操作系统、授权状态、复现步骤及预期和实际结果。新增权限或改变存储结构前，建议先讨论升级方案。

## 2. 从 dev 创建工作分支

工作分支按 `类型/简短描述` 命名。类型与改动目的对应，描述使用小写英文，单词之间用连字符连接。每个分支聚焦一项改动。

- `feat/notes-export` 为插件新增导出功能
- `fix/task-sidebar` 修复插件侧栏布局
- `docs/plugin-permissions` 补充权限说明
- `test/plugin-upgrade` 补充升级测试

在 GitHub 上 Fork [Islune-plugins](https://github.com/mozhi-t/Islune-plugins)。即使 Fork 只复制了 `main`，也可以从上游取得 `dev`。将下面的 `YOUR-USERNAME` 换成你的 GitHub 用户名。以下示例创建修复分支。

```powershell
git clone https://github.com/YOUR-USERNAME/Islune-plugins.git
Set-Location Islune-plugins
git remote add upstream https://github.com/mozhi-t/Islune-plugins.git
git fetch upstream
git switch -c fix/task-sidebar upstream/dev
```

已有本地副本时，先用 `git remote -v` 确认 `origin` 指向你的 Fork、`upstream` 指向原仓库。确认没有未提交的改动后，执行最后两行即可。

## 3. 准备环境

安装 Git、Node.js 24+ 和 pnpm 12.6.0。仅改文档可直接检查内容和链接。

```powershell
pnpm install --frozen-lockfile
./docs/plugin-development/install-tools.ps1
```

[安装脚本](docs/plugin-development/install-tools.ps1)下载并校验 Windows 版 Extism JS 和 Binaryen。其他环境请按[工具说明](docs/plugin-development/getting-started.md)配置 `extism-js`、`wasm-merge` 和 `wasm-opt`。

## 4. 修改并构建插件

在对应目录修改插件实现并补充测试。修复缺陷时，先用原版本复现问题。对照[清单说明](docs/plugin-development/manifest.md)检查入口、权限和数据定义。官方组件改动前按[开发入门](docs/plugin-development/getting-started.md)使用 HeroUI React MCP 查阅文档和示例，新页面遵循[动效规范](docs/plugin-development/motion.md)。

```powershell
pnpm plugin build plugins/official/task-list
pnpm plugin validate plugins/official/task-list
pnpm test
```

将 `task-list` 换成受影响的目录名。`pnpm test` 覆盖发布工具和官方插件单元测试。修改共享工具时可用 `pnpm build` 构建全部官方插件。界面改动还需运行浏览器回归测试。

```powershell
pnpm exec playwright install chromium
pnpm test:e2e
```

## 5. 验证安装、授权与升级

**官方插件**使用 `official.` 标识，打包需要官方发布密钥。普通贡献者可在本地构建、校验和测试。没有对应的签名包时，在 PR 标明“未验证安装，等待签名包”，保留未完成的复选框，并给出维护者可执行的验证步骤。请勿索取或提交发布私钥。

根据实际改动验证以下场景，并记录结果。

- **权限**。说明每项新增[权限](docs/plugin-development/permissions.md)的用途。测试首次拒绝、已有授权、撤权后再次操作，确认未获授权时有明确提示。
- **数据**。结构变化时提升 `schemaVersion`。在旧版写入测试记录，原地升级后核对内容和设置，再新增、编辑并重启检查。保留原插件 ID 和数据命名空间。
- **版本**。发布前将变更插件的 `manifest.json` 与 `package.json` 同步升版。验证升级时使用高于已安装版本的包。共享 SDK 变更写明兼容的主程序版本。

## 6. 提交并推送

按[Git 提交规范](GIT_COMMIT_CONVENTION.zh-CN.md)使用 `type(scope): 中文描述` 格式，标题和中文正文之间空一行。中文描述以「新增」「修复」「优化」「完善」等动词开头，写清具体改动，标题含前缀最多 50 个字符，末尾不加句号。正文补充细节，测试结果写进 PR。Android 和桌面端的改动分开提交，除非两端改动完全相同。

以下示例用 `git add -p` 逐块选择改动。新文件需另用 `git add -- 文件路径` 添加。提交前核对暂存内容，排除构建产物、插件包、签名私钥和真实用户数据。

```powershell
git status --short
git add -p
git diff --cached
git diff --cached --check
git commit -m "fix(plugins/task-list): 修复桌面端任务清单侧栏在窄窗口下出现横向滚动条的问题" -m "缩小窗口时，较长的任务名称会在侧栏内换行，无需左右滚动就能读完。"
git fetch upstream
git merge upstream/dev
git push -u origin HEAD
```

如果合并出现冲突，先解决冲突、暂存并执行 `git merge --continue`，再复测受影响的功能并推送。

## 7. 提交 PR 并跟进评审

在 [GitHub](https://github.com/mozhi-t/Islune-plugins/pulls) 选择 **New pull request**，跨 Fork 比较你的分支与 **mozhi-t/Islune-plugins 的 dev**。核对文件列表，按 [PR 模板](.github/PULL_REQUEST_TEMPLATE.md)填写。

1. 在「变更」中列出插件 ID、关联 Issue、问题和解决方式。界面变更可附脱敏截图。
2. 在「更新日志」中按新增、修复、其他概括用户能感知的变化。
3. 在「验证」中列出实际执行的构建、测试和安装结果，以及授权和升级检查。未执行项注明原因。
4. 在「兼容的主程序版本」中区分已实测版本和预计支持范围。

评审后在原分支修改、复测、提交并执行 `git push`，回复相关讨论并请求复审。日期清单、官方插件表、签名与面向 `main` 的发版 PR 由维护者按[批量发布说明](docs/releasing.md)处理。
