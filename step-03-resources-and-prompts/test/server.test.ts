import { SELF } from "cloudflare:test";
import { describe, expect, it } from "vitest";

async function rpc(method: string, params: Record<string, unknown>) {
	const response = await SELF.fetch("https://example.com/mcp", {
		method: "POST",
		headers: {
			"content-type": "application/json",
			accept: "application/json, text/event-stream",
		},
		body: JSON.stringify({
			jsonrpc: "2.0",
			id: crypto.randomUUID(),
			method,
			params,
		}),
	});

	const text = await response.text();
	// createMcpHandler may answer in JSON or SSE depending on mode; handle both.
	const dataLine = text.split("\n").find((line) => line.startsWith("data: "));
	const payload = dataLine ? JSON.parse(dataLine.slice(6)) : JSON.parse(text);
	return { status: response.status, payload };
}

async function callTool(name: string, args: Record<string, unknown> = {}) {
	return rpc("tools/call", { name, arguments: args });
}

interface ToolResult {
	isError?: boolean;
	content?: Array<{ type: string; text?: string }>;
	structuredContent?: unknown;
}

function expectDualResult(result: ToolResult) {
	expect(result.isError).toBeUndefined();
	expect(typeof result.content?.[0]?.text).toBe("string");
	expect((result.content?.[0]?.text ?? "").length).toBeGreaterThan(0);
	expect(result.structuredContent).toBeDefined();
}

describe("step-03 notes MCP server", () => {
	it("lists the four notes tools with their annotations", async () => {
		const { payload } = await rpc("tools/list", {});
		const tools = payload.result?.tools ?? [];
		expect(tools.map((tool: { name: string }) => tool.name).sort()).toEqual([
			"create_note",
			"delete_note",
			"get_note",
			"list_notes",
		]);

		const byName = Object.fromEntries(
			tools.map((tool: { name: string }) => [tool.name, tool]),
		);
		expect(byName.list_notes.annotations.readOnlyHint).toBe(true);
		expect(byName.get_note.annotations.readOnlyHint).toBe(true);
		expect(byName.create_note.annotations.readOnlyHint).toBe(false);
		expect(byName.create_note.annotations.destructiveHint).toBe(false);
		expect(byName.delete_note.annotations.readOnlyHint).toBe(false);
		expect(byName.delete_note.annotations.destructiveHint).toBe(true);
		for (const tool of tools) {
			expect(tool.title).toBeTruthy();
			expect(tool.description).toBeTruthy();
			expect(tool.outputSchema).toBeTruthy();
			expect(tool.annotations).toBeTruthy();
		}
	});

	it("creates, lists, reads and deletes a note in KV", async () => {
		const created = await callTool("create_note", {
			text: "Called Ali at Karachi Foods; wants a price list on Friday.",
			tag: "price list",
		});
		expect(created.status).toBe(200);
		expectDualResult(created.payload.result);
		const note = created.payload.result?.structuredContent?.note;
		expect(note.id).toMatch(/^[a-zA-Z0-9_-]{1,64}$/);
		expect(note.text).toContain("Karachi Foods");
		expect(note.tag).toBe("price list");
		expect(created.payload.result?.content?.[0]?.text).toContain(note.id);

		const fetched = await callTool("get_note", { id: note.id });
		expectDualResult(fetched.payload.result);
		expect(fetched.payload.result?.structuredContent?.note).toEqual(note);

		const listed = await callTool("list_notes", { tag: "price list" });
		expectDualResult(listed.payload.result);
		expect(listed.payload.result?.structuredContent?.notes).toEqual([note]);
		expect(listed.payload.result?.structuredContent?.count).toBe(1);

		const deleted = await callTool("delete_note", { id: note.id });
		expectDualResult(deleted.payload.result);
		expect(deleted.payload.result?.structuredContent).toEqual({
			deletedId: note.id,
			deleted: true,
		});

		const missing = await callTool("get_note", { id: note.id });
		expect(missing.payload.result?.isError).toBe(true);
		expect(missing.payload.result?.structuredContent).toBeUndefined();
		expect(missing.payload.result?.content?.[0]?.text).toContain("list_notes");
	});

	it("returns actionable tool errors for invalid input and unknown IDs", async () => {
		const cases: Array<[string, Record<string, unknown>, string]> = [
			["create_note", { text: "   " }, "text"],
			["create_note", { text: "x".repeat(501) }, "500"],
			["create_note", {}, "text"],
			["get_note", { id: "bad id!" }, "list_notes or create_note"],
			["list_notes", { sort: "random" }, "newest"],
			["list_notes", { limit: 99 }, "50"],
		];
		for (const [name, args, hint] of cases) {
			const response = await callTool(name, args);
			expect(response.payload.error).toBeUndefined();
			expect(response.payload.result?.isError).toBe(true);
			expect(response.payload.result?.structuredContent).toBeUndefined();
			expect(response.payload.result?.content?.[0]?.text).toContain(hint);
		}

		const missingGet = await callTool("get_note", {
			id: "does-not-exist-0000",
		});
		expect(missingGet.payload.result?.isError).toBe(true);
		expect(missingGet.payload.result?.content?.[0]?.text).toContain(
			"list_notes",
		);

		const missingDelete = await callTool("delete_note", {
			id: "does-not-exist-0000",
		});
		expect(missingDelete.payload.result?.isError).toBe(true);
		expect(missingDelete.payload.result?.content?.[0]?.text).toContain(
			"list_notes",
		);
	});

	it("keeps concurrent note calls isolated", async () => {
		const texts = ["note alpha", "note beta", "note gamma"];
		const created = await Promise.all(
			texts.map((text) => callTool("create_note", { text })),
		);
		const ids = created.map(
			(r) => r.payload.result?.structuredContent?.note?.id as string,
		);
		expect(new Set(ids).size).toBe(texts.length);

		const fetched = await Promise.all(
			ids.map((id) => callTool("get_note", { id })),
		);
		for (let i = 0; i < texts.length; i++) {
			expect(fetched[i].payload.result?.structuredContent?.note?.text).toBe(
				texts[i],
			);
		}

		await Promise.all(ids.map((id) => callTool("delete_note", { id })));
	});
});

