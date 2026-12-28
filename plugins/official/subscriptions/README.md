# 订阅管理

在总览中查看本月预计扣费、订阅总数和 7 天内到期的服务。点击总数或到期数可筛选卡片，点击分类图可查看各类服务的月均费用。续费日历支持按月浏览和按日查看。

添加时在底部面板中选择应用，也可以搜索别名、按分类筛选或自定义名称。预设只提供名称、图标和分类。填入套餐价格，确认周期和到期日期即可保存。默认关闭自动续费。可在插件设置中修改新建订阅的默认值。提醒、试用和备注等选项放在“更多设置”中。

## 统计与提醒

- 本月预计扣费按当前有效订阅的自动续费日期推算，包括当月已经过去的预计扣费日。月均费用把有效订阅折算为每月成本，包含手动续订的服务。各币种独立计算。
- 到期范围包含今天和第 7 天。手动订阅临近到期或已经过期时，点击卡片上的“续费”并确认，即可更新一个周期。此操作只更新本地记录，不会发起付款。自动续费服务按周期推算下一次日期，保留原始账单日以处理月底和闰年。
- 开启通知权限后，主程序运行时会按程序时区在提醒日的上午 9 点通知，默认提前 3 天。错过提醒时会在到期前补发。同一条订阅每期只提醒一次，自动续费后会推算下期。试用结束单独提醒，已暂停、取消或过期的订阅不发提醒。无需打开订阅页。
- 全局搜索收录订阅名称、说明、备注和网址。
- 沿用 `official.subscriptions`、原有数据表及小组件 ID。页面和小组件只读取订阅，升级后保留既有付款记录。

## 实现和验证

界面复用 `@islune/ui` 的 Sheet、Card、Select、DatePicker、Calendar、ProgressBar 等组件。应用标识使用本地打包的 [Simple Icons](https://www.npmjs.com/package/simple-icons)、内置矢量图和文字标记，避免向外部服务发送订阅名称。分类图用 CSS 绘制紧凑的环形图，并用文本列出分类和百分比。卡片重排使用 Motion，小组件和页面遵循减少动效设置。

在仓库根目录执行以下命令。签名与打包见[批量发布](../../../docs/releasing.md)。

```powershell
pnpm --filter @islune/plugin-subscriptions typecheck
pnpm test
pnpm test:e2e subscriptions.spec.ts
pnpm plugin build plugins/official/subscriptions
pnpm plugin validate plugins/official/subscriptions
```
