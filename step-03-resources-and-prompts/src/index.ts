import { AsyncLocalStorage } from "node:async_hooks";
import { McpServer } from "@modelcontextprotocol/server";
import { createMcpHandler } from "agents/mcp/server";
import { registerNotesPrompts, registerNotesResources, registerNotesTools, type NotesEnv } from "./notes.ts";

// createMcpHandler ignores the `env` argument, so carry this request's bindings
// in async local storage: no binding or request data is kept in module scope
// between requests, and each call reads the KV namespace of its own Worker env.
const requestEnv = new AsyncLocalStorage<NotesEnv>();

// The handler exposes notify controls (backed by its event bus). A resource
// list-changed notification only reaches clients that have an open
// subscriptions/listen stream on THIS handler instance; see README/notes below.
const handler = createMcpHandler(
	() => {
		const server = new McpServer({
			name: "learn-mcp-step-03",
			version: "1.0.0",
		});

		const getKv = () => requestEnv.getStore()?.NOTES;
		registerNotesTools(server, getKv, () => {
			void handler.notify.resourcesChanged();
		});
		registerNotesResources(server, getKv);
		registerNotesPrompts(server);

		return server;
	},
	{ route: "/mcp" },
);

export default {
	fetch(request: Request, env: NotesEnv, ctx: ExecutionContext) {
		return requestEnv.run(env, () => handler(request, env, ctx));
	},
};
