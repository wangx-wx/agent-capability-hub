# Kysely 双数据库支持

## 决策

在保留 Kysely 的前提下，支持 SQLite 和 PostgreSQL。`DATABASE_DIALECT` 选择 `sqlite` 或 `postgres`，默认 `sqlite`；SQLite 使用 `DATABASE_PATH`，PostgreSQL 使用必填的 `DATABASE_URL`。

数据库结构继续由已提交的 Kysely 迁移版本管理，服务启动时迁移到最新版本。`DatabaseSchema` 是编译期类型，不作为运行时实体或自动建表来源。迁移必须同时通过 SQLite 与 PostgreSQL 验证；少量 dialect 专属 SQL 封装在数据访问模块。

SQLite 是默认、本机单实例模式；PostgreSQL 是可选部署模式。数据库类型选择不会转换或复制已有数据。已有 SQLite 数据库迁往 PostgreSQL 需要单独执行数据导出、类型映射、导入与关联校验。

## 验证范围

- SQLite 持续运行完整 API 测试。
- PostgreSQL 使用独立、可丢弃的测试数据库执行全量迁移以及初始化、事务和关键读写集成验证，连接通过 `DATABASE_TEST_URL` 提供。
- PostgreSQL 测试不得指向含用户数据的环境；迁移测试会创建应用表并写入初始化数据。

## 历史决策

本规格取代 [20261121 技术选型](20261121-technology-selection.md) 中“只实现 SQLite、PostgreSQL 留待后续评估”及对应的单数据库验证范围。历史文档保留原文，以本文记录后续决策。
