<div align="center">

# Agent Capability Hub

**A self-hosted AI Agent Capability Hub combining a local multi-agent collaboration workbench, an Agent Skills Plaza, a unified MCP / REST tool gateway, fine-grained RBAC, and audit analytics.**

[![CI](https://github.com/wangx-wx/agent-capability-hub/actions/workflows/ci.yml/badge.svg)](https://github.com/wangx-wx/agent-capability-hub/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-4F46E5.svg)](./LICENSE)
[![Node.js](https://img.shields.io/badge/Node.js-24%20LTS-339933.svg)](https://nodejs.org/)
[![pnpm](https://img.shields.io/badge/pnpm-11-F69220.svg)](https://pnpm.io/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.9-3178C6.svg)](https://www.typescriptlang.org/)

[简体中文](./README.md) · **English**

[Key Features](#key-features) · [Architecture](#agent-collaboration-architecture) · [Quick Start](#quick-start) · [Environment Variables](#environment-variables) · [Testing & Deployment](#testing--production-deployment) · [Contributing](#contributing--license)

</div>

---

## Overview

**Agent Capability Hub** is a single-instance, self-hosted capability hub for developers and engineering teams:

1. **Local Multi-Agent Collaboration**: Orchestrate **Codex, Claude Code, Antigravity CLI, and Pi** inside the same local project workspace with `@mention` handoffs and native permission approvals—without stripping any native CLI capabilities.
2. **Skills Discovery & Distribution**: Browse public skills without signing in, manage GitHub skill sources, and copy ready-to-run `npx skills` commands for 13+ popular agents.
3. **Unified MCP/REST Governance & Audit**: Expose native MCP servers and REST-to-MCP tools (manual / OpenAPI / cURL) through one `/mcp` endpoint with role-based access control, multi-key management, and audit analytics backed by SQLite (zero-config default) or PostgreSQL.

---

## Screenshots

| Skills Plaza (Light) | Skills Plaza (Dark) |
| :---: | :---: |
| ![Skills Plaza Light](./docs/assets/skills-plaza-light.png) | ![Skills Plaza Dark](./docs/assets/skills-plaza-dark.png) |

| Roles & Grants (Light) | Roles & Grants (Dark) |
| :---: | :---: |
| ![Roles Light](./docs/assets/roles-light.png) | ![Roles Dark](./docs/assets/roles-dark.png) |

---

## Key Features

- **Local Multi-Agent Collaboration Workbench**: Available at `/#/agent-discussions` without login (local-only anonymous API). Features a collapsible workspace/task sidebar, a top **Team Roster Bar** switching between the shared Collaboration Timeline and individual native Agent transcripts, and an on-demand Task Inspector drawer. Supports 1–4 local native CLIs (Codex, Claude Code, Antigravity CLI, Pi) with role presets, additive custom prompts, task-level team protocol editing, pre-creation full prompt preview, `@mention` handoffs, inline native permission approval cards for out-of-workspace actions, read-only native session parsing (collapsible tool calls & inline images), one-click timeline screenshot sharing, and Markdown export.
- **Public Skills Plaza Homepage**: Visitors land directly on `/` without logging in to browse published skills, filter by repository, pick a target Agent (`antigravity`, `codex`, `claude-code`, `gemini-cli`, `cline`, `opencode`, and 7 more), and copy ready-to-run `npx skills` install commands.
- **GitHub Skill Source Discovery**: Admins register public GitHub repositories or subpaths, parse `SKILL.md` metadata, and selectively publish skills with `public` or role-gated `restricted` visibility while preserving selections across snapshot refreshes.
- **Unified MCP & REST Integration**: Connect native MCP servers (Streamable HTTP / SSE) with diff-preview tool sync, or map REST APIs into MCP tools via manual definition, OpenAPI specs, or cURL commands—complete with an inline test runner.
- **Fine-Grained RBAC**: Grant access per service, tool, or restricted skill. Multiple roles merge via union; unauthorized resources remain hidden and blocked by default.
- **API Keys & Audit Analytics**: Manage user-scoped API keys with expiration and revocation. Every formal `/mcp` invocation is recorded in the selected database with duration, success rate, trend charts, and searchable audit logs.
- **Modern Light / Dark / System Theme**: Built on the *Indigo Nebula* design system with zero-flash theme initialization and full responsive support across desktop, tablet, and mobile.

---

## Tech Stack & Layout

- **Backend (`apps/api`)**: Node.js 24 LTS, Express 5, TypeScript 5.9, `@modelcontextprotocol/*` SDK, Kysely (SQLite by default, PostgreSQL supported)
- **Frontend (`apps/web`)**: React 19, Vite 7, Tailwind CSS v4, Radix UI, Lucide Icons, Sonner
- **Testing**: Vitest + Supertest (API), Playwright (Browser E2E)

```text
agent-capability-hub/
├── .github/        # CI workflow, Dependabot, and Issue / PR templates
├── apps/
│   ├── api/        # Express 5 + MCP Server + SQLite/PostgreSQL (Kysely)
│   └── web/        # React 19 + Tailwind CSS v4 Portal & Console
├── docs/assets/    # README preview screenshots
├── specs/          # Architecture, protocol & implementation specs
└── data/           # Default SQLite database directory
```

---

## Agent Collaboration Architecture

The Agent workbench uses a **lightweight single-machine architecture** (React workbench + Express `@mention` scheduler + lightweight DB index + local native CLIs) with no external queue service and zero database writes for fine-grained reasoning/tool stream events.

```mermaid
flowchart LR
  subgraph Web["Frontend Workbench (apps/web)"]
    Left["Collapsible Sidebar: Workspaces & Tasks"]
    Center["Main Stage: Team Roster Bar (Timeline / Native Transcripts) + @mention Composer"]
    Drawer["On-Demand Drawer: Task Inspector & Prompt / Protocol Editor"]
  end

  subgraph API["Backend Scheduler & API (apps/api)"]
    Routes["REST API & SSE (/api/agent-discussions)"]
    Scheduler["Discussions Scheduler (@mention / Serial Fallback / 6-Step Cap)"]
    Journal["AgentJournal In-Memory SSE Buffer"]
    Approval["Native Approval Queue (Pauses Idle Timeout)"]
    Reader["TranscriptFiles Read-Only Native Session Parser"]
  end

  subgraph Storage["Dual-Layer Storage"]
    DB[("SQLite / PostgreSQL Index\nProjects / Tasks / Prompts / sessionId / Final Replies")]
    NativeFS[("Local Native Session Files\n~/.codex · ~/.claude · ~/.pi · ~/.gemini")]
  end

  subgraph CLIs["Local Native CLI Processes (Shared Workspace)"]
    Codex["Codex (app-server)"]
    Claude["Claude Code (stream-json)"]
    Agy["Antigravity CLI (acp)"]
    Pi["Pi (rpc)"]
  end

  Web <-->|"HTTP / SSE"| Routes
  Routes --> Scheduler
  Routes --> Reader
  Scheduler --> Journal
  Journal -->|"Live Incremental Stream"| Routes
  Scheduler <--> Approval
  Approval <-->|"Inline Approval Cards"| Routes
  Scheduler <-->|"Lightweight Metadata & Replies"| DB
  Scheduler <-->|"Native Protocol + Incremental Resume"| CLIs
  CLIs -->|"Native Persistence"| NativeFS
  Reader -->|"Read-Only Parse & Fold"| NativeFS
```

---

## Quick Start

### Prerequisites

- **Node.js** 24 LTS (pinned in [`.node-version`](./.node-version))
- **pnpm** 11 (`pnpm@11.9.0`)

### Install & Run

```bash
git clone https://github.com/wangx-wx/agent-capability-hub.git
cd agent-capability-hub
pnpm install --frozen-lockfile
cp .env.example .env
```

Set `ADMIN_USERNAME` and a strong `ADMIN_PASSWORD` in `.env`, then start both servers:

```bash
pnpm dev
```

- **Public Skills Plaza**: `http://localhost:5173/`
- **Local Agent Workbench (local-only, no login required)**: `http://localhost:5173/#/agent-discussions`
- **Admin Workspace**: Click **Login** at the top-right or visit `http://localhost:5173/#/overview`
- **API & MCP Server**: `http://0.0.0.0:3100` (`/api` and `/mcp` are proxied automatically in dev)
- **SQLite Database**: Stored at `data/agent-capability-hub.sqlite` by default

---

## Environment Variables

The Agent workbench is available at `http://localhost:5173/#/agent-discussions` without login. Anonymous Agent APIs accept local connections only; the browser, backend, and CLIs run on the same machine. On macOS, select a project folder through the system picker or enter its absolute path. CLIs must be installed and authenticated under the backend OS account; Antigravity uses `agy acp --login` for initial authentication. See the [project workbench implementation record](./specs/20261130-agent-project-implementation.md) for native records and verification limits.

See [`.env.example`](./.env.example) for the full template:

| Variable | Default | Description |
| --- | --- | --- |
| `ADMIN_USERNAME` | `admin` | Initial admin username |
| `ADMIN_PASSWORD` | — | Initial admin password (required; use a strong random secret) |
| `API_HOST` | `0.0.0.0` | API server bind host |
| `API_PORT` | `3100` | API server bind port |
| `AGENT_COLLABORATION_ENABLED` | `true` | Enable the local Agent collaboration workbench (`true` to enable, `false` to disable without loading backend agent routes/resources or the frontend workbench bundle) |
| `DATABASE_DIALECT` | `sqlite` | Database type: `sqlite` or `postgres` |
| `DATABASE_PATH` | `data/agent-capability-hub.sqlite` | SQLite database file path (SQLite only; optional) |
| `DATABASE_URL` | — | PostgreSQL connection string (required when `DATABASE_DIALECT=postgres`) |
| `MCP_PUBLIC_ORIGIN` | — | Public origin displayed for MCP endpoints (e.g. `https://api.example.com`); falls back to `VITE_MCP_BASE_URL` → `VITE_API_BASE_URL` → `window.location.origin` |
| `CORS_ALLOWED_ORIGINS` | — | Comma-separated browser origins allowed to call `/api/*` for split frontend/backend deployments |
| `SESSION_COOKIE_SAME_SITE` | `strict` | Session cookie `SameSite` attribute: `strict`, `lax`, or `none` (`none` enforces `Secure` for cross-site HTTPS) |
| `MCP_ALLOWED_ORIGINS` | `http://localhost:5173` | Comma-separated allowed browser origins |
| `MCP_MAX_IMPORT_BYTES` | `10485760` | Max OpenAPI / import payload size in bytes |
| `MCP_MAX_REQUEST_BYTES` | `10485760` | Max MCP request body size in bytes |
| `MCP_MAX_RESPONSE_BYTES` | `10485760` | Max MCP response body size in bytes |
| `MCP_MAX_SCHEMA_DEPTH` | `64` | Max JSON Schema nesting depth |
| `MCP_MAX_SCHEMA_NODES` | `100000` | Max JSON Schema node count |

> Changing `DATABASE_DIALECT` connects to the selected data source and runs migrations; it does not copy existing SQLite data to PostgreSQL.

---

## Testing & Production Deployment

```bash
pnpm typecheck   # TypeScript check across workspaces
pnpm test        # Backend Vitest unit & API tests
pnpm test:e2e    # Playwright E2E suite (in-memory DB, prefers local Chrome)
pnpm build       # Production build for API & Web
```

To run in production:

```bash
pnpm build
pnpm --filter @ach/api start
```

Serve `apps/web/dist/` behind a reverse proxy (Nginx / Caddy) with HTTPS and same-origin proxying for `/api` and `/mcp`. Protect the SQLite database file, or restrict PostgreSQL account access and protect its backups, according to [`SECURITY.md`](./SECURITY.md).

---

## Specifications

- [Agent Native Collaboration & `@mention` Handoff Spec](./specs/20261130-agent-native-mention-collab.md)
- [PostgreSQL & SQLite Support (Kysely)](./specs/20261202-kysely-postgres-support.md)
- [MCP & REST Operations Guide](./specs/20261123-mcp-operations.md)
- [Skills Plaza Implementation Spec](./specs/20261128-skills-hub-implementation.md)
- [Backend Directory Structure](./specs/20261123-backend-directory-structure.md)
- [UI Layout & Theme System Spec](./specs/20261128-ui-layout-refresh.md)

---

## Contributing & License

Contributions are welcome! Please review:
- [Contributing Guide](./CONTRIBUTING.md)
- [Changelog](./CHANGELOG.md)
- [Security Policy](./SECURITY.md)
- [Code of Conduct](./CODE_OF_CONDUCT.md)

Licensed under the [MIT License](./LICENSE).
