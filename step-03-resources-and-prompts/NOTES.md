# Step 03 notes

Live MCP URL: https://learn-mcp-step-03.hello-mcp-step01.workers.dev/mcp

## Server review (each feature, which primitive, and why)

| Feature | Primitive | Who controls it | Why this primitive fits | Keep / move? |
|---|---|---|---|---|
| `list_notes` (filter by tag, sort, limit; returns notes + count/truncated) | **Tool** | **Model-controlled** (model decides when to call and with what args) | The model needs to discover what exists, get IDs, and query by tag/sort/limit at question time. It takes parameters chosen by the model and returns structured results for reasoning. A static resource can't express "list notes tagged X, newest first". | **Keep as tool.** No move. (A browsable index resource could exist, but the parameterized query belongs as a tool.) |
| `get_note` (read one note by ID) | **Tool** | **Model-controlled** | The model often needs one specific note mid-task after it learns an ID from `list_notes`. Model picks the ID and timing. | **Keep as tool.** It overlaps with `note://{id}` reads, but the control differs (model fetch vs. user/app attach), so having both is intentional. |
| `create_note` (save text + optional tag) | **Tool** | **Model-controlled** | Has a side effect (writes to KV) and takes model-chosen arguments. Only tools fit actions that change state. | **Keep as tool.** Must not move (resources/prompts must not perform writes). |
| `delete_note` (delete by ID) | **Tool** | **Model-controlled** | Destructive side effect (permanent delete). Needs explicit model/tool invocation and destructive annotation. | **Keep as tool.** Must not move. |
| `note://{id}` note resources + `note://{id}` resource template (`resources/list`, `resources/templates/list`, `resources/read`) | **Resource** (template-backed) | **App/user-controlled** (host/user chooses what to browse/attach; model doesn't decide to "call" it) | Each note is read-only context with a stable URI. This lets a person/host attach a specific note to the conversation without asking the model to run a tool. The template advertises the address shape; `resources/read` returns the note text. | **Keep as resource.** No move. This is the right primitive for user-selected context. |
| `resources/list_changed` notification after create/delete (`handler.notify.resourcesChanged()`) | **Server notification supporting resources** (not a separate primitive) | Server-initiated signal to subscribed clients | Keeps resource lists fresh after mutations. Sent via the handler bus; only reaches clients with an open `subscriptions/listen` stream on the same handler instance (fine for this stateless/single-handler step). | **Keep.** Not a feature to move; it's correct supporting behavior for the resource list. |
| `summarize_notes` (optional `tag` arg; returns messages instructing the model to use `list_notes` / `get_note` / `note://{id}`) | **Prompt** | **User-controlled** (a person explicitly picks it) | A reusable "summarize my notes" workflow that users repeat. As a prompt it packages the instruction text and the tag argument; the server does no work itself and the model performs the summary using tools/resources. | **Keep for this step as the prompt example.** Long-term, move this workflow to a **skill over MCP** (step 10) — see below. Do not move it to a tool (the model should write the summary) and do not make it a resource (it’s a workflow, not data). |

## Why MCP prompts are rarely used today, and how a skill (step 10) differs
- **Prompts are rarely used in practice.** They are still in the MCP spec (not deprecated), but most clients surface them inconsistently (some hide them behind menus, some don't show them well), and many servers don't bother exposing them. A prompt is just a server-supplied message template: it can't do work on its own, and the user has to notice it and pick it manually.
- **Who picks it.** A **prompt** is *user-controlled*: a person explicitly chooses it (slash command/menu). A **skill** (served over MCP in step 10) is packaged know-how the *model* can load when the task calls for it (with the host/client governing availability) — the user doesn't have to remember a menu item.
- **When it loads / what it contains.** A prompt is fetched as a one-off bundle of messages at the moment the user invokes it (`prompts/get`). A skill is a richer, reusable procedure/resource the model can read on demand (`skill://` resources / `resources/read`) and follow, and it can reference tools/resources as needed. Skills carry durable instructions/workflow, not just a single templated message.
- **Why skills work better across clients.** Because the model decides when to apply a skill (based on the task), skills don't depend on a client exposing a prompts UI consistently. They travel with the server as resources, compose with tools, and scale to real procedures; prompts remain a small, client-dependent convenience. That's why this step keeps `summarize_notes` small and step 10 moves reusable know-how to skills.

## Suggestions (what should move / what to watch)
- **No primitive changes needed now.** The side-effecting actions are tools, the user-attachable note content is a resource, and the repeatable user-picked workflow is a prompt. Nothing is misclassified.
- **Move `summarize_notes` to a skill in step 10.** Keep the prompt here only as the step-3 teaching example; the durable/cross-client form of this workflow is a skill.
- **Keep `get_note` and `note://{id}` both.** They expose the same data through different control models (model-driven fetch vs. user-attached context). Only collapse them if a client never uses one of those modes.
- **Don't turn `list_notes` into a resource.** Its value is parameterized, model-chosen filtering/sorting; a resource would be static or awkwardly templated. (A fixed `notes://recent` resource would be reasonable later only if users often want to attach "recent notes" as context.)
- **Do not move writes to resources/prompts.** `create_note`/`delete_note` must remain tools because they mutate state.

## Verification Screenshots

Live MCP endpoint: `https://learn-mcp-step-03.hello-mcp-step01.workers.dev/mcp`

- [Claude verification](./claude.png)
- [ChatGPT verification](./chatgpt.png)

## Reflection
- I learned that tools are model-controlled actions and parameterized queries, resources are app/user-selected read-only context with stable URIs, and prompts are user-picked instruction templates that let the model do the work using tools and resources.
- The hard parts were UTF-8 BOM files (stripped them so `npm run dev`, typecheck and tests run cleanly), the stateless handler not exposing a `subscriptions/listen` stream (confirmed `resourcesChanged()` is wired and checked the live notification behavior directly), and different Claude/ChatGPT resource-and-prompt UIs (used the MCP Inspector plus a manual prompt fallback to verify).
- Next on my own I will explore how skills over MCP (step 10) replace one-off prompts with reusable workflows, and how clients handle resource subscriptions and list-changed notifications in practice.
