# Bad tool design vs. good tool design

`bad-tool.ts` is a deliberately bad version of `create_note`. It is **not** registered by `src/index.ts`, so the live server exposes only the four good notes tools. It exists so you can see what the model loses when a tool is vague.

| | Bad: `do_it` | Good: `create_note` |
| --- | --- | --- |
| **Name** | `do_it` — says nothing about saving a note or what kind of action it takes. | `create_note` — verb + noun; the model can map "save this" to it at a glance. |
| **Description** | None. The model has to guess from the name alone. | "Save a new note with its text and optional tag, returning the new note's ID for later get_note or delete_note calls. Use when the user asks to save, record or remember a note." It says *when* to use it and points to its sibling tools. |
| **Input schema** | `data: z.any()` — accepts a string, a number, an object with any keys. Nothing tells the model what to put in, and nothing catches a malformed call. | `text` required (trimmed, 1–500 characters), optional `tag` (trimmed, 1–40), with `.describe()` on both. Wrong types, empty text and oversized text are rejected before storage. |
| **Title and annotations** | Missing, so the host assumes the default (`readOnlyHint: false`, `destructiveHint: true`) and may treat every call as risky. | `title: "Create Note"`, `readOnlyHint: false`, `destructiveHint: false`, `idempotentHint: false`, `openWorldHint: false` — an additive write, not a destructive one. |
| **Output** | `content: [{ type: "text", text: "ok" }]` — no note ID, no text, no `structuredContent`. The model cannot follow up with `get_note` or `delete_note`. | Short text summary plus `structuredContent: { note }` matching `outputSchema`, including the generated `id`, `createdAt` and optional `tag`. |
| **Errors** | None written by hand; a failure becomes an opaque exception. | Clear `isError: true` messages with a next step: invalid input names the offending field and limit; an unknown ID says to call `list_notes`; a missing `NOTES` binding or KV outage names the cause. |

## Why the good version gets called correctly more often

Tool names, descriptions and schemas are **prompts** sent to the model on every `tools/list` call. `do_it` gives the model almost no signal, so when a user says "remember that Karachi Foods wants a price list on Friday", the model may guess wrong, pass the note as `{ "data": { "body": "..." } }`, or call `do_it` when it meant to look up an existing note. Even if it calls `do_it` successfully, the reply `"ok"` gives it no ID to use in a follow-up, so the next turn has to guess again.

`create_note` removes those guesses. The name and "Use when the user asks to save, record or remember a note" match the user's intent; the tight schema tells the model the exact two fields it may supply; the description distinguishes it from `list_notes`, `get_note` and `delete_note`; and the structured reply with a fresh `id` hands the model the exact handle it needs for the next call. Accurate annotations let the host treat a save as a normal additive write while still asking before a delete, and recoverable errors let the model correct itself instead of ending the turn with a crash.

The same principle applies to the other three tools: one clear job per tool, a tight Zod 4 schema, a description that says when to use it, structured output, and honest hints. In step 7 you will try five realistic prompts in Claude and ChatGPT without naming any tool; this comparison is what those prompts test.
