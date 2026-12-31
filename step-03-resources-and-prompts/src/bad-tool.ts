import type { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";

/**
 * Deliberately BAD tool design, kept in a separate file for comparison only.
 * It is intentionally vague, loosely typed, undocumented and unannotated, and
 * is NOT registered by src/index.ts. Do not copy this pattern into a real
 * server; see BAD-TOOL-COMPARISON.md next to it.
 */
export function registerBadTool(server: McpServer): void {
	server.registerTool(
		"do_it",
		{
			// No description: the model has no clue when to call this tool or
			// how it differs from list_notes, get_note or create_note.
			// No title or annotations: the host assumes the worst case.
			inputSchema: z.object({
				// z.any() is used deliberately here to show a loose schema that
				// lets almost anything through with no validation or hint.
				data: z.any(),
			}),
		},
		async () => {
			// Bare confirmation with no ID, no structuredContent and no way for
			// the model to refer to what it just created.
			return { content: [{ type: "text", text: "ok" }] };
		},
	);
}
