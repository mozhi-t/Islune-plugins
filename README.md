# Islune 官方插件

五个官方插件位于 `plugins/official/`，每个目录包含自己的代码、清单、设置、数据结构和版本。
`plugins/examples/focus-timer` 是可构建和安装的第三方插件示例。

插件开发在 `dev` 分支进行。`main` 受保护，维护者准备好合并后通过 PR 提交。

## 开发

`pnpm test` 运行发布工具和插件单元测试。安装 Chromium 测试浏览器后，`pnpm test:e2e` 运行插件界面回归测试。

使用 Node.js 24、仓库声明的 pnpm 版本，以及 [工具安装脚本](docs/plugin-development/install-tools.ps1)。
`packages/` 保存此仓库构建所需的 SDK、CLI、协议和共享组件快照。

```powershell
pnpm install --frozen-lockfile
./docs/plugin-development/install-tools.ps1
pnpm plugin build plugins/examples/focus-timer
pnpm plugin pack plugins/examples/focus-timer
```

在 Islune 的「设置 → 插件」启用第三方安装，再导入示例 `dist` 下的 `.islune-plugin` 文件。

- [插件开发入门](docs/plugin-development/getting-started.md)
- [拉取请求要求](CONTRIBUTING.md)
- [批量发布说明](docs/releasing.md)
