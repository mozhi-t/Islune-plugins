# Islune 插件仓库 Git 提交规范

[English](GIT_COMMIT_CONVENTION.md)

## 提交格式

```text
type(scope): English subject

English description
```

每次提交的标题和正文都必须使用英文，两者之间留一行空行。

- `type` 和 `scope` 使用小写。左括号紧跟在类型后面，冒号后留一个空格。
- 在 `type(scope):` 后以体现改动类型的动词原形开头，例如新增功能用 `Add`、修复缺陷用 `Fix`、优化用 `Improve`。用完整的短句写清具体改动及其涉及的功能、组件或流程。标题最多 50 个字符，包含前缀、空格和标点，结尾省略句号。
- 正文写清涉及的组件和改动后的行为，必要时说明适用场景或触发条件。产品名和技术标识符采用官方拼写。

## 正文写法

修复类提交写清受影响的插件或组件、故障表现和触发场景。新增功能或优化时，说明改动后的行为。重构时，说明调整了哪些职责。升级依赖时，写明依赖名称和目标版本。

- 只有一项改动时，用一行详细说明。
- 有多项紧密相关的改动时，每项各写一行，使用项目符号列出。每条写清改了什么，以及改动适用于哪里或如何生效。
- 每次提交聚焦一个目标。无关改动分别提交。即使改动相关，也尽量避免一次涉及过多模块。

涉及用户功能的改动，正文优先写新增能力、操作行为的变化，或用户遇到的问题如何解决。实现细节只在有助于理解这些变化时补充。验证步骤和测试结果写在 PR 或评审记录里。专门调整测试的提交，写明覆盖范围的变化。

## 平台边界

Android 与桌面端的改动必须分开提交。只有本次所有改动在两端完全一致时，才可以放在同一次提交中。这条规则适用于源代码、配置和测试。

Windows、Linux 和 macOS 使用同一个桌面端宿主。同一目标下，这些系统的改动可以放在同一次桌面端提交中，包括打包调整。

两端共用的代码使用对应共享包或模块的 `scope`。

## 类型

| 类型       | 用途                             | 常用英文动词                  |
| ---------- | -------------------------------- | ----------------------------- |
| `feat`     | 新功能或新能力                   | Add, introduce, integrate     |
| `fix`      | 缺陷修复                         | Fix, prevent, restore         |
| `opt`      | 性能、易用性或外观上的可感知改进 | Reduce, streamline, improve   |
| `refactor` | 保持外部行为一致的结构调整       | Split, extract, merge, rename |
| `docs`     | 文档改动                         | Document, clarify, update     |
| `chore`    | 构建、依赖、配置和维护工作       | Upgrade, configure, clean up  |

## 范围

| 范围                    | 对应位置                                                              |
| ----------------------- | --------------------------------------------------------------------- |
| `plugins/<plugin>`      | 官方插件或示例插件，例如 `plugins/task-list` 或 `plugins/focus-timer` |
| `official-plugin-tools` | 官方插件的共享工具与宿主适配                                          |
| `ui`                    | `packages/ui`                                                         |
| `plugin-sdk`            | `packages/plugin-sdk`                                                 |
| `plugin-protocol`       | `packages/plugin-protocol`                                            |
| `plugin-cli`            | `packages/plugin-cli`                                                 |
| `repo`                  | 仓库文档、工程工具、CI 和发布基础设施                                 |

按改动所属的插件或包选择 `scope`。需要细分到模块时，使用斜杠连接包名和模块名，写成 `package/module`。同一目标涉及多个包时，使用主要受影响的范围。

## 示例

### 单项改动

```text
fix(plugins/task-list): Fix sidebar overflow

Prevent the task list sidebar from scrolling horizontally in narrow desktop windows.
```

### 多项相关改动

```text
feat(plugins/notes): Add note export options

- Add a Markdown export action to the note menu.
- Use the note title as the default export filename.
```
