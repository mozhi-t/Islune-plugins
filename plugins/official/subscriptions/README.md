# 订阅与开销

清单定义功能和数据访问权限。运行 `pnpm plugin build plugins/official/subscriptions` 构建，发布流程见 [批量发布](../../../docs/releasing.md)。

扣费提醒由插件的 database/schema.json 定义。仅对启用和试用中的订阅，在扣费日当地时间上午 9 点前按设置的天数提醒。全局搜索只收录订阅名称、说明、备注和网址。
