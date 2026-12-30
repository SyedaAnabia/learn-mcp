# Step 00 Readiness Notes

- Tool versions: Node v26.15.1, npm 11.21.3, Git 2.56.1.windows.2, Cloudflare CLI (cf) 1.4.0 (Wrangler 4.177.0)
- Setup note: No Claude Pro / free tier; completed Step 00 using PowerShell, local files, and web AI workflow.

## Commands Run
- `node -v` -> `v26.15.1`
- `npm -v` -> `11.21.3`
- `git --version` -> `git version 2.56.1.windows.2`
- `npx wrangler --version` -> `4.177.0`
- `npx cf --version` -> `1.4.0`
- `$env:STOCKROOM_ENV = "dev"` and `echo $env:STOCKROOM_ENV` -> `dev` (same session)
- `echo $env:STOCKROOM_ENV` (new PowerShell window) -> empty/blank
- `curl.exe -i https://api.github.com/repos/panaversity/learn-mcp` -> `HTTP/1.1 200 OK`, `Content-Type: application/json; charset=utf-8`
- `curl.exe -s https://api.github.com/repos/panaversity/learn-mcp | Select-String "default_branch"` -> `"default_branch": "main",`

## Seven Checks
| Check | Passed? | What I read |
| --- | --- | --- |
| 1. Git and GitHub | Pending push/tag | Forked and cloned in GitHub Desktop; diff, commit (`step-00: readiness check`), tag (`step-00-done`), and push remaining |
| 2. The terminal | Yes | Verified CLI versions and `STOCKROOM_ENV` session isolation in PowerShell |
| 3. Reading TypeScript | Yes | `checkStock` example in `README.md`: Zod `.int()` validation fails for `2.5`, `await fetch` waits for promise, `404` makes `res.ok` false |
| 4. HTTP, JSON and APIs | Yes | `curl.exe -i` check (`200 OK`, `application/json`, `"default_branch": "main"`) |
| 5. SQL basics | Yes | `customers`/`orders` query in `README.md`: result `Karachi Foods | 500` (`WHERE o.total > 100` filters out order 12) |
| 6. Keeping secrets safe | Yes | Verified `.gitignore` rule for `.dev.vars`; local `.dev.vars` vs prod `cf workers secrets update NEON_URL` and rotating leaked keys first |
| 7. Working with Claude in a Claude project | N/A (Free tier) | No Claude Pro / Cowork folder attach; documented manual local + free web AI fallback (never commit/push via AI) |

## Reflection
- Learned: CLI version checks, session-scoped environment variables, HTTP/JSON responses, TypeScript/SQL basics, and `.gitignore` secret protection.
- Hard part & fix: Working without Claude Pro / Cowork; completed Step 00 locally using PowerShell, local files, and web AI.
- Next on my own: Finish GitHub Desktop commit/tag/push for Step 00, then open `step-01-hello-world/` to start Step 01.