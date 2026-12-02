<div align="center">

# Agent Capability Hub

**A self-hosted AI Agent Capability Hub for MCP servers, REST-to-MCP tools, an Agent Skills Plaza, role-based access control, and audit analytics.**

[![License: MIT](https://img.shields.io/badge/License-MIT-4F46E5.svg)](./LICENSE)
[![Node.js](https://img.shields.io/badge/Node.js-24%20LTS-339933.svg)](https://nodejs.org/)
[![pnpm](https://img.shields.io/badge/pnpm-11-F69220.svg)](https://pnpm.io/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.9-3178C6.svg)](https://www.typescriptlang.org/)

[简体中文](./README.md) · **English**

</div>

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

- **Local Agent Project Workbench**: Open the public Agent collaboration home tab, select a local project folder, and create tasks organized by a host agent. Codex, Claude Code, Antigravity CLI, and Pi collaborate through dedicated sessions. Select an agent to read native inputs, public reasoning, execution records, and results, with targeted supplements, pause/resume, cancellation, retries, and Markdown export.
- **Public Skills Plaza Homepage**: Visitors land directly on `/` without logging in to browse published skills, filter by repository, pick a target Agent (`antigravity`, `codex`, `claude-code`, `gemini-cli`, `cline`, `opencode`, and 7 more), and copy ready-to-run `npx skills` install commands.
- **GitHub Skill Source Discovery**: Admins register public GitHub repositories or subpaths, parse `SKILL.md` metadata, and selectively publish skills with `public` or role-gated `restricted` visibility while preserving choices across refreshes.
- **Unified MCP & REST Integration**: Connect native MCP servers (Streamable HTTP / SSE) with diff-preview tool sync, or map REST APIs into MCP tools via manual definition, OpenAPI specs, or cURL commands—complete with an inline test runner.
- **Fine-Grained RBAC**: Grant access per service, tool, or restricted skill. Multiple roles merge via union; unauthorized resources remain hidden and blocked by default.
- **API Keys & Audit Analytics**: Manage user-scoped API keys with expiration and revocation. Every formal `/mcp` invocation is recorded in the selected database with duration, success rate, trend charts, and searchable audit logs.
- **Modern Light / Dark / System Theme**: Built on the *Indigo Nebula* design system with zero-flash theme initialization and full responsive support across desktop, tablet, and mobile.

---

## Tech Stack & Layout

- **Backend (`apps/api`)**: Node.js 24 LTS, Express 5, TypeScript, `@modelcontextprotocol/*` SDK, Kysely (SQLite by default, PostgreSQL supported)
- **Frontend (`apps/web`)**: React 19, Vite 7, Tailwind CSS v4, Radix UI, Lucide Icons, Sonner
- **Testing**: Vitest + Supertest (API), Playwright (Browser E2E)

```text
agent-capability-hub/
├── apps/
│   ├── api/        # Express 5 + MCP Server + SQLite/PostgreSQL (Kysely)
│   └── web/        # React 19 + Tailwind CSS v4 Portal & Console
├── docs/assets/    # README preview screenshots
├── specs/          # Architecture, protocol & implementation specs
└── data/           # Default SQLite database directory
```

---

## Quick Start

### Prerequisites

- **Node.js** 24 LTS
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
| `DATABASE_DIALECT` | `sqlite` | Database type: `sqlite` or `postgres` |
| `DATABASE_PATH` | `data/agent-capability-hub.sqlite` | SQLite database file path (SQLite only; optional) |
| `DATABASE_URL` | — | PostgreSQL connection string (required when `DATABASE_DIALECT=postgres`) |
| `MCP_ALLOWED_ORIGINS` | `http://localhost:5173` | Comma-separated allowed browser origins |
| `MCP_MAX_IMPORT_BYTES` | `10485760` | Max OpenAPI / import payload size in bytes |
| `MCP_MAX_REQUEST_BYTES` | `10485760` | Max MCP request body size in bytes |
| `MCP_MAX_RESPONSE_BYTES` | `10485760` | Max MCP response body size in bytes |
| `MCP_MAX_SCHEMA_DEPTH` | `64` | Max JSON Schema nesting depth |
| `MCP_MAX_SCHEMA_NODES` | `100000` | Max JSON Schema node count |

Changing `DATABASE_DIALECT` connects to the selected data source and runs migrations; it does not copy existing SQLite data to PostgreSQL.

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

## Contributing & License

Contributions are welcome! Please review:
- [Contributing Guide](./CONTRIBUTING.md)
- [Security Policy](./SECURITY.md)
- [Code of Conduct](./CODE_OF_CONDUCT.md)

Licensed under the [MIT License](./LICENSE).
