https://learn-mcp-step-01.hello-mcp-step01.workers.dev/mcp

# Step 01 notes

Completed Step 01 (`step-01-hello-world/`) after Step 00 readiness checks (Node v26.15.1, npm 11.21.3, Git 2.56.1, `cf` 1.4.0). Built a minimal stateless MCP server on Cloudflare Workers named `learn-mcp-step-01` over Streamable HTTP at `/mcp` with two read-only tools: `greet` (required `name`, tested with "Syeda") and `get_time` (optional IANA `timezone`, default `UTC`, tested with "Asia/Karachi"), with no auth, database, or other bindings.

## Steps completed (1 to 8)

1. Project setup & scaffolding: Scaffolded the Worker in `step-01-hello-world/` with `package.json`, `tsconfig.json`, `cloudflare.config.ts`, `vite.config.ts`, and entry files, keeping `README.md` untouched.
2. Tools implemented: Added `greet` and `get_time` with input/output schemas and stateless factory registration per request.
3. Local run & Inspector: Installed dependencies (`npm install`), started local dev (`npm run dev` / `cf dev` at `http://localhost:5173`), connected MCP Inspector via Streamable HTTP (`http://localhost:5173/mcp`), and listed/called both tools.
4. Concurrency test: Kept `test/server.test.ts` covering `tools/list` and 20 concurrent `greet` calls for isolated responses (noting that local Vitest earlier hit a native binding issue before verification).
5. Cloudflare deploy: Authenticated with `npx cf auth login`, deployed with `npm run deploy` (`cf deploy`), and obtained `https://learn-mcp-step-01.hello-mcp-step01.workers.dev/mcp`.
6. Claude setup: Added the custom connector (`start-mcp-step01`), verified `greet` and `get_time`, and prepared `claude.png`.
7. ChatGPT setup: Added the custom MCP server using `No authorization` (after initial OAuth discovery issues), verified `greet` and `get_time`, and prepared `chatgpt.png`.
8. Code review & notes: Reviewed the code, applied cleanups, verified `npm run typecheck`, `npm test`, and `npm run build`, and updated `NOTES.md` without editing `README.md` or committing via AI.

## Statelessness

`src/index.ts` creates one `createMcpHandler(createServer, { route: "/mcp" })` at module scope and calls `createServer()` per request so each request gets a fresh `McpServer` with no request, user, `env`, `ctx`, or server state stored at module scope.

## Code review

- Removed an unused `bindings` import in `cloudflare.config.ts` and a redundant `fetch` wrapper in `src/index.ts` (`export default { fetch: handler }`).
- Added the missing `test` script to `package.json`, deduplicated JSON/SSE reply parsing in `test/server.test.ts`, and labelled `get_time`'s ISO timestamp as UTC.

## Reflection

- I learned how to build, clean up, and deploy a stateless remote MCP server on Cloudflare Workers and test its tools across MCP Inspector, Claude, and ChatGPT.
- The hard part was ChatGPT OAuth discovery failing initially and a local Vitest native binding issue; I got through it by switching ChatGPT to `No authorization`, verifying with `typecheck`, `build`, and tests, and checking live client calls.
- Next I will learn how to design better tool schemas and how authentication adds a verified user to these tools.