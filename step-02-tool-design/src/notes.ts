import type { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";

export interface NotesEnv {
	NOTES: KVNamespace;
}

const NOTE_ID = /^[a-zA-Z0-9_-]{1,64}$/;
const KEY_PREFIX = "note:";

const noteIdSchema = z
	.string()
	.regex(NOTE_ID, "Use an ID returned by list_notes or create_note")
	.describe("ID of a saved note, as returned by list_notes or create_note");

// One schema gives the stored note's TypeScript type, runtime check and JSON Schema.
export const noteSchema = z.object({
	id: noteIdSchema,
	text: z.string().min(1).max(500),
	tag: z.string().min(1).max(40).optional(),
	createdAt: z.string().datetime(),
});
export type Note = z.infer<typeof noteSchema>;

const listNotesInputSchema = z.object({
	tag: z
		.string()
		.trim()
		.min(1)
		.max(40)
		.optional()
		.describe("Return only notes with this exact tag (1-40 characters)"),
	sort: z
		.enum(["newest", "oldest"])
		.default("newest")
		.describe("Order by creation time; defaults to newest first"),
	limit: z
		.number()
		.int()
		.min(1)
		.max(50)
		.default(20)
		.describe("Maximum number of notes to return (1-50)"),
});

const listNotesOutputSchema = z.object({
	notes: z.array(noteSchema),
	count: z.number().int().min(0),
	truncated: z.boolean(),
});

const getNoteInputSchema = z.object({ id: noteIdSchema });
const getNoteOutputSchema = z.object({ note: noteSchema });

const createNoteInputSchema = z.object({
	text: z
		.string()
		.trim()
		.min(1)
		.max(500)
		.describe("The note to save, 1 to 500 characters"),
	tag: z
		.string()
		.trim()
		.min(1)
		.max(40)
		.optional()
		.describe("Optional short label in the user's own words, 1 to 40 characters"),
});
const createNoteOutputSchema = z.object({ note: noteSchema });

const deleteNoteInputSchema = z.object({ id: noteIdSchema });
const deleteNoteOutputSchema = z.object({
	deletedId: noteIdSchema,
	deleted: z.literal(true),
});

const noteKey = (id: string) => `${KEY_PREFIX}${id}`;

const MISSING_BINDING_ERROR =
	"Notes storage is not configured: the NOTES KV binding is missing. Check cloudflare.config.ts.";
const STORAGE_ERROR =
	"Could not reach the notes store. Try the same call again shortly.";

// Tool execution errors are returned as results (isError: true) so the model
// sees the message and can recover, rather than crashing the transport.
function toolError(text: string) {
	return { isError: true as const, content: [{ type: "text" as const, text }] };
}

async function readNote(kv: KVNamespace, id: string): Promise<Note | null> {
	const raw = await kv.get(noteKey(id), "text");
	if (raw === null) return null;
	try {
		const parsed = noteSchema.safeParse(JSON.parse(raw));
		return parsed.success ? parsed.data : null;
	} catch {
		// Ignore a corrupt entry instead of failing every list call.
		return null;
	}
}

export function registerNotesTools(
	server: McpServer,
	getKv: () => KVNamespace | undefined,
): void {
	// Each tool returns a short text summary for clients that read only
	// content[].text plus structuredContent matching its outputSchema for typed
	// clients and future widgets. Annotations tell the host which calls are
	// safe to auto-approve and which need a confirmation prompt.
	server.registerTool(
		"list_notes",
		{
			title: "List Notes",
			description:
				"List saved account notes with their full text, ID, tag and creation time, optionally filtered by tag. Use when the user asks what notes exist, wants to read several notes, or needs a note ID; use get_note when they already have an ID and want only that note.",
			inputSchema: listNotesInputSchema,
			outputSchema: listNotesOutputSchema,
			annotations: {
				readOnlyHint: true,
				destructiveHint: false,
				idempotentHint: true,
				openWorldHint: false,
			},
		},
		async ({ tag, sort, limit }) => {
			const kv = getKv();
			if (!kv) return toolError(MISSING_BINDING_ERROR);

			let result: z.infer<typeof listNotesOutputSchema>;
			try {
				// KV list() returns keys only, so load the values of the matching keys.
				const { keys, list_complete } = await kv.list({
					prefix: KEY_PREFIX,
					limit,
				});
				const notes = (
					await Promise.all(
						keys.map((key) =>
							readNote(kv, key.name.slice(KEY_PREFIX.length)),
						),
					)
				)
					.filter((note): note is Note => note !== null)
					.filter((note) => tag === undefined || note.tag === tag)
					.sort((a, b) =>
						sort === "newest"
							? b.createdAt.localeCompare(a.createdAt)
							: a.createdAt.localeCompare(b.createdAt),
					);
				result = {
					notes,
					count: notes.length,
					truncated: !list_complete,
				};
			} catch {
				return toolError(STORAGE_ERROR);
			}

			const lines = result.notes.map(
				(note) =>
					`- [${note.id}]${note.tag ? ` [${note.tag}]` : ""}: ${note.text}`,
			);
			const text = [
				result.notes.length === 0
					? "No notes found."
					: `Found ${result.notes.length} note${result.notes.length === 1 ? "" : "s"}:`,
				...lines,
				...(result.truncated
					? ["More notes exist; narrow the tag filter to see older ones."]
					: []),
			].join("\n");
			return {
				content: [{ type: "text", text }],
				structuredContent: result,
			};
		},
	);

	server.registerTool(
		"get_note",
		{
			title: "Get Note",
			description:
				"Read one saved note by its ID and return its full text, tag and creation time. Use when the user already has a note ID and wants just that note; use list_notes to find IDs or to read several notes.",
			inputSchema: getNoteInputSchema,
			outputSchema: getNoteOutputSchema,
			annotations: {
				readOnlyHint: true,
				destructiveHint: false,
				idempotentHint: true,
				openWorldHint: false,
			},
		},
		async ({ id }) => {
			const kv = getKv();
			if (!kv) return toolError(MISSING_BINDING_ERROR);

			let note: Note | null;
			try {
				note = await readNote(kv, id);
			} catch {
				return toolError(STORAGE_ERROR);
			}
			if (!note) {
				return toolError(
					`Note "${id}" was not found. Call list_notes to see valid note IDs.`,
				);
			}
			return {
				content: [
					{
						type: "text",
						text: `Note ${note.id}${note.tag ? ` [${note.tag}]` : ""}: ${note.text}`,
					},
				],
				structuredContent: { note },
			};
		},
	);

	server.registerTool(
		"create_note",
		{
			title: "Create Note",
			description:
				"Save a new note with its text and optional tag, returning the new note's ID for later get_note or delete_note calls. Use when the user asks to save, record or remember a note.",
			inputSchema: createNoteInputSchema,
			outputSchema: createNoteOutputSchema,
			annotations: {
				readOnlyHint: false,
				destructiveHint: false,
				idempotentHint: false,
				openWorldHint: false,
			},
		},
		async ({ text, tag }) => {
			const kv = getKv();
			if (!kv) return toolError(MISSING_BINDING_ERROR);

			const note = noteSchema.parse({
				id: crypto.randomUUID(),
				text,
				...(tag !== undefined ? { tag } : {}),
				createdAt: new Date().toISOString(),
			});
			try {
				await kv.put(noteKey(note.id), JSON.stringify(note));
			} catch {
				return toolError(STORAGE_ERROR);
			}
			return {
				content: [
					{
						type: "text",
						text: `Saved note ${note.id}${note.tag ? ` tagged "${note.tag}"` : ""}.`,
					},
				],
				structuredContent: { note },
			};
		},
	);

	server.registerTool(
		"delete_note",
		{
			title: "Delete Note",
			description:
				"Permanently delete one saved note by its ID. Use only when the user explicitly asks to remove or delete a note; call list_notes first if you do not have the ID.",
			inputSchema: deleteNoteInputSchema,
			outputSchema: deleteNoteOutputSchema,
			annotations: {
				readOnlyHint: false,
				destructiveHint: true,
				idempotentHint: false,
				openWorldHint: false,
			},
		},
		async ({ id }) => {
			const kv = getKv();
			if (!kv) return toolError(MISSING_BINDING_ERROR);

			let existing: Note | null;
			try {
				existing = await readNote(kv, id);
			} catch {
				return toolError(STORAGE_ERROR);
			}
			if (!existing) {
				return toolError(
					`Note "${id}" was not found. Call list_notes to see valid note IDs.`,
				);
			}
			try {
				await kv.delete(noteKey(id));
			} catch {
				return toolError(STORAGE_ERROR);
			}
			return {
				content: [{ type: "text", text: `Deleted note ${id}.` }],
				structuredContent: { deletedId: id, deleted: true },
			};
		},
	);
}
