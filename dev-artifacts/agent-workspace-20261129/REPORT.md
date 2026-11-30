# Agent 项目工作台验证报告

2026-11-29 开始，2026-11-30 完成交付。分支 `dev_agent_workspace_261129`。实现、使用和限制见[实施记录](../../specs/20261130-agent-project-implementation.md)。

| 验证 | 结果 | 证据 |
| --- | --- | --- |
| API 全量 | 58 文件、156 测试通过 | [38-api-final.txt](38-api-final.txt) |
| 浏览器全量 | 17 测试通过 | [40-browser-final.txt](40-browser-final.txt) |
| 类型检查 | 全仓通过 | [41-typecheck-final.txt](41-typecheck-final.txt) |
| 构建 | 全仓通过，存在资源包大小告警 | [39-build-final.txt](39-build-final.txt) |
| 四种真实会话文件 | 全部定位并读取成功 | [native-records-observed.json](native-records-observed.json)、[探测脚本](probe-native-records.mts) |

公共接口测试覆盖匿名项目与任务、目录选择与取消、四种原生格式、当前分支、跨执行模式顺序、缺失文件恢复、公开事件补齐与去重、分页、部分末行追加和长记录预算。

真实文件探测只使用前轮已完成小组的原生会话 ID，不扫描输出其他私人会话正文。本轮没有重复请求模型，也没有改变登录或供应商配置。Codex 文件样本只有可读输入和消息；加密或未公开思考不能据此声称已还原。

桌面及移动端截图：projects-desktop.png、projects-mobile.png、context-desktop.png、context-mobile.png。全仓回归生成的旧路径截图复制到 regression-screenshots/，原历史文件已恢复。

初始失败与纠错日志保留。02-public-green.txt、10-claude-transcript-green.txt 文件名来自当时尝试，内容仍为失败；后续 03-public-green.txt、12-claude-session-green.txt 为通过证据。33-session-order-red.txt 是测试夹具未结束的失败，34-session-order-red.txt 复现真正的会话排序错误，35-session-order-green.txt 为修正通过证据。

系统选择器在外部进程边界使用夹具验证，真实 macOS 对话框未自动操作。页面显示网页会话记录，不嵌入可交互终端。超大内容有标识；原生格式未提供的内容不能重建。
