# 提交插件变更

- 提交标题沿用 [Islune Git 提交规范](GIT_COMMIT_CONVENTION.md)，格式为 `type(scope): 中文描述`。插件改动可用 `plugins/插件目录名`，例如 `fix(plugins/task-list): 修复窄窗口中的任务侧栏横向滚动`。共享宿主适配使用 `official-plugin-tools`，仓库配置使用 `repo`。
- 在对应插件目录提交代码和验证结果。每个用户可见变更都应有「新增」「修复」或「其他」条目。
- 发布前提升发生变化的插件版本，同时更新 `manifest.json` 和 `package.json`。
- 涉及权限时说明用途，并验证旧授权和撤权状态。涉及数据结构时提升 `schemaVersion`，附上保留用户数据的升级验证。
- 在拉取请求中注明构建、测试和安装结果。共享 SDK 的变更需要说明兼容的主程序版本。
