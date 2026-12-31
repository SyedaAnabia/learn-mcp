import { McpServer } from "@modelcontextprotocol/server";
import { createMcpHandler } from "agents/mcp/server";
import { describe, expect, it } from "vitest";
import { registerNotesTools } from "../src/notes.ts";

function handlerWith(kv: KVNamespace | undefined) {
	return createMcpHandler(
		() => {
			const server = new McpServer({
				name: "step-03-error-test",
				version: "1.0.0",
			});
			registerNotesTools(server, () => kv);
			return server;
		},
		{ route: "/mcp" },
	);
}

async function callTool(
	handler: ReturnType<typeof handlerWith>,
	name: string,
	args: Record<string, unknown> = {},
) {
	const response = await handler(
		new Request("https://example.com/mcp", {
			method: "POST",
			headers: {
				"content-type": "application/json",
				accept: "application/json, text/event-stream",
			},
			body: JSON.stringify({
				jsonrpc: "2.0",
				id: crypto.randomUUID(),
				method: "tools/call",
				params: { name, arguments: args },
			}),
		}),
		{},
		{} as ExecutionContext,
	);
	const text = await response.text();
	const dataLine = text.split("\n").find((line) => line.startsWith("data: "));
	return { status: response.status, payload: JSON.parse(dataLine ? dataLine.slice(6) : text) };
}

describe("step-03 storage error handling", () => {
	it("returns a tool error instead of throwing when NOTES is not bound", async () => {
		const { status, payload } = await callTool(
			handlerWith(undefined),
			"create_note",
			{ text: "A note" },
		);
		expect(status).toBe(200);
		expect(payload.error).toBeUndefined();
		expect(payload.result?.isError).toBe(true);
		expect(payload.result?.content?.[0]?.text).toContain(
			"NOTES KV binding is missing",
		);
	});

	it("returns a retryable tool error when KV fails", async () => {
		const failingKv = {
			list: async () => {
				throw new Error("KV unavailable");
			},
		} as unknown as KVNamespace;
		const { status, payload } = await callTool(
			handlerWith(failingKv),
			"list_notes",
		);
		expect(status).toBe(200);
		expect(payload.error).toBeUndefined();
		expect(payload.result?.isError).toBe(true);
		expect(payload.result?.content?.[0]?.text).toContain("Try the same call again");
	});
});

