# 本地 Agent 协作交互时序

日期：2026-11-29。本文保留旧固定阶段的历史交互，依据[旧实施记录](20261129-agent-collaboration-implementation.md)。

后续需求调整见[小组协作范围](20261129-agent-team-scope.md)：主持人分工、按轮等待成员、定向补充及可观察的实施。该调整已实现，见[小组实施记录](20261129-agent-team-implementation.md)；下列时序保留为历史记录。

核心规则：**阶段内并行，阶段之间等待全员完成，平台负责汇集和转发意见。**

## 完整讨论时序

```mermaid
sequenceDiagram
    actor U as 用户／网页
    participant H as 平台
    participant C as Codex
    participant L as Claude Code
    participant A as Antigravity CLI
    participant P as Pi

    U->>H: 创建话题：目标、背景、参与者与职责
    H-->>U: 保存话题
    U->>H: 订阅实时状态与发言
    U->>H: 开始讨论
    H-->>U: 返回已开始，后台执行

    Note over H,P: 按参与者列表顺序，依次创建专用会话
    H->>C: 创建会话
    C-->>H: 返回会话标识
    H->>L: 创建会话
    L-->>H: 返回会话标识
    H->>A: 创建会话
    A-->>H: 返回会话标识
    H->>P: 创建会话
    P-->>H: 返回会话标识

    Note over U,H: 全程通过 SSE 展示状态和可见文本分片
    Note over H,P: 第一阶段：相同背景，各自独立提案

    par Codex 提案
        H->>C: 目标、背景、职责
        C-->>H: 提案完成
    and Claude 提案
        H->>L: 目标、背景、职责
        L-->>H: 提案完成
    and Antigravity 提案
        H->>A: 目标、背景、职责
        A-->>H: 提案完成
    and Pi 提案
        H->>P: 目标、背景、职责
        P-->>H: 提案完成
    end

    Note over H: 每份完成的发言分别保存到 SQLite<br/>全员成功完成后推进下一阶段

    loop 第二阶段审阅、第三阶段修订
        Note over H,P: 固定本阶段输入快照<br/>传入同伴新增发言，自身会话保留历史
        par Codex 回应
            H->>C: 阶段任务＋同伴意见
            C-->>H: 回应完成
        and Claude 回应
            H->>L: 阶段任务＋同伴意见
            L-->>H: 回应完成
        and Antigravity 回应
            H->>A: 阶段任务＋同伴意见
            A-->>H: 回应完成
        and Pi 回应
            H->>P: 阶段任务＋同伴意见
            P-->>H: 回应完成
        end
        Note over H: 保存发言与引用关系，等待全员成功完成
    end

    H->>C: 汇总讨论：方案、共识、分歧、风险、计划
    Note over H,C: 第一位参与者负责汇总，本图以 Codex 为例
    C-->>H: 最终方案
    H->>H: 检查是否还有未处理的用户补充
    H-->>U: 保存结果，标记讨论完成
    H->>H: 释放自有 Agent 会话
```

图中创建顺序为示例，实际取决于参与者列表；创建会话完成不等于已经验证模型可用，认证、服务限制等错误也可能在发送任务后出现。

正常四方讨论共 **13 条 Agent 发言**：4 条提案、4 条审阅、4 条修订、1 条汇总。未解决的分歧保留在结果中，供用户决定。

## 中途补充要求

```mermaid
sequenceDiagram
    actor U as 用户
    participant H as 平台
    participant G as 参与 Agent

    H->>G: 已提交当前阶段任务
    U->>H: 补充新要求
    H->>H: 事务检查话题状态并保存输入
    H-->>U: 已保存
    Note over H,G: 当前回合继续使用原输入快照
    G-->>H: 当前回合完成
    H->>G: 下一阶段任务，附上新增要求
    G-->>H: 根据新要求回应
```

补充可以发生在任一运行阶段。A 已回答、B 仍在思考时，B 在下一阶段读取 A 的新意见；当前阶段的输入不会因其他参与者先完成而改变。

若补充发生在汇总期间，平台在预算内继续汇总，处理新增要求后再结束：

```mermaid
sequenceDiagram
    actor U as 用户
    participant H as 平台
    participant S as 汇总 Agent

    H->>S: 提交汇总任务
    U->>H: 补充要求
    H->>H: 保存新输入
    S-->>H: 返回本次汇总
    H->>H: 发现当前汇总尚未处理新输入
    H->>S: 附上新要求，再次汇总
    S-->>H: 返回修订结果
    H->>H: 事务确认无未处理输入，保存最终结果
    H-->>U: 讨论完成
```

因此，用户中途补充可能使发言数超过 13。话题完成后不再接收补充；继续完善时新建话题并带入原方案。

## 暂停、继续与结束

```mermaid
sequenceDiagram
    actor U as 用户
    participant H as 平台
    participant G as 参与 Agent

    H->>G: 当前阶段任务
    U->>H: 暂停讨论
    H-->>U: 标记暂停
    G-->>H: 已开始的回合继续完成
    H->>H: 保存结果，暂不派发下一阶段
    U->>H: 继续讨论
    H->>G: 下一阶段任务

    opt 用户选择结束讨论
        U->>H: 结束讨论
        H->>G: 取消并关闭自有会话
        H-->>U: 已取消，保留已保存记录
    end
```

暂停阻止下一阶段派发，已开始的回合允许完成；若当前就是最后一次汇总且没有新的待处理输入，仍可能直接完成话题。关闭网页不取消后台任务。讨论时间预算包含暂停等待时间。

## 失败与重试

- 任一参与者回合失败后，平台保留已经成功保存的发言，话题进入失败状态，不继续推进后续阶段。
- 用户处理对应 CLI、权限或预算问题后可重试。
- 重试创建新专用会话，恢复完整公开上下文（包括该 Agent 自身旧提案），补齐未完成部分，保留成功的同伴发言。
- 公开上下文恢复不等于恢复原生私有推理或工具历史。

## 当前默认值与原生接口

| 项目 | 当前行为 |
| --- | --- |
| 参与者 | 2–4 位不同 Coding Agent |
| 阶段 | 提案 → 审阅 → 修订 → 汇总 |
| 汇总者 | 参与者列表中的第一位 |
| 单回合期限 | 90 秒 |
| 整体讨论期限 | 10 分钟 |
| 回答正文预算 | 每回合 256 KiB |
| 原生协议流预算 | 每回合 4 MiB，独立于正文 |
| 发送上下文预算 | 每回合 64 KiB |
| 网页同步 | SSE 状态快照与可见文本，完成发言持久化 |

平台连接器分别使用 Codex App Server、Claude Code 流式 JSON、Antigravity CLI ACP 和 Pi RPC。模型及登录沿用本机配置；原生重试通知和 token 状态通知不会作为正式发言转交。

## 实现依据

- [调度与上下文](../apps/api/src/modules/agents/discussions.ts)：会话创建、阶段快照、并行执行、增量消息、汇总和重试。
- [原生连接器](../apps/api/src/modules/agents/session.ts)：各协议的任务、文本、完成及失败处理。
- [网页事件流](../apps/api/src/modules/agents/events.ts)：SSE 快照、访问检查、反压和关闭。
- [真实四方记录](../dev-artifacts/agent-collab-20261129/live-codex-claude-antigravity-pi.json)：13 条发言及相互引用。
