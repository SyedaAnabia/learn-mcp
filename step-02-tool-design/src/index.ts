import { AsyncLocalStorage } from "node:async_hooks";
import { McpServer } from "@modelcontextprotocol/server";
import { createMcpHandler } from "agents/mcp/server";
import { registerNotesTools, type NotesEnv } from "./notes.ts";

// createMcpHandler ignores the `env` argument, so carry this request's bindings
// in async local storage: no binding or request data is kept in module scope
// between requests, and each call reads the KV namespace of its own Worker env.
const requestEnv = new AsyncLocalStorage<NotesEnv>();

function createServer() {
	const server = new McpServer({
		name: "learn-mcp-step-02",
		version: "1.0.0",
	});

	registerNotesTools(server, () => requestEnv.getStore()?.NOTES);

	return server;
}

// Create the handler once at module scope. The factory builds a fresh McpServer
// per request so no request data is kept in module scope.
const handler = createMcpHandler(createServer, { route: "/mcp" });

export default {
	fetch(request: Request, env: NotesEnv, ctx: ExecutionContext) {
		return requestEnv.run(env, () => handler(request, env, ctx));
	},
};
