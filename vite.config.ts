import { defineConfig, loadEnv } from "vite";
import type { Plugin } from "vite";
import react from "@vitejs/plugin-react";

const legacyChatPath = "/api/openrouter-chat";
const agentPath = "/api/agent";
const defaultModel = "openai/gpt-4o-mini";
const upstreamTimeoutMs = 20000;

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "");
  // Prefer a server-only key; fall back to the VITE_-prefixed one so existing .env files keep working.
  const apiKey = (env.OPENROUTER_API_KEY || env.VITE_OPENROUTER_API_KEY)?.trim();
  const model = (env.GUIDE_MODEL || env.VITE_GUIDE_MODEL)?.trim() || defaultModel;

  return {
    plugins: [react(), openRouterProxy(apiKey, model)]
  };
});

function openRouterProxy(apiKey: string | undefined, model: string): Plugin {
  return {
    name: "openrouter-proxy",
    configureServer(server) {
      // Rich agent endpoint: forwards messages + tools, non-streaming, with a timeout.
      server.middlewares.use(agentPath, async (request, response) => {
        response.setHeader("Content-Type", "application/json");

        if (request.method !== "POST") {
          response.statusCode = 405;
          response.end(JSON.stringify({ error: "Agent endpoint only accepts POST." }));
          return;
        }

        if (!apiKey) {
          response.statusCode = 503;
          response.end(JSON.stringify({ error: "no_api_key", message: "Set OPENROUTER_API_KEY to enable live AI." }));
          return;
        }

        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), upstreamTimeoutMs);
        try {
          const rawBody = await readRequestBody(request);
          const body = normalizeAgentBody(JSON.parse(rawBody), model);
          const upstream = await fetch("https://openrouter.ai/api/v1/chat/completions", {
            method: "POST",
            signal: controller.signal,
            headers: {
              "Content-Type": "application/json",
              "Authorization": `Bearer ${apiKey}`,
              "HTTP-Referer": "http://localhost",
              "X-Title": "Nimbus CRM Agent"
            },
            body: JSON.stringify(body)
          });

          response.statusCode = upstream.status;
          response.end(await upstream.text());
        } catch (error) {
          response.statusCode = 502;
          response.end(JSON.stringify({
            error: "upstream_failed",
            message: error instanceof Error ? error.message : "Agent proxy failed."
          }));
        } finally {
          clearTimeout(timeout);
        }
      });

      // Legacy endpoint kept for backward compatibility.
      server.middlewares.use(legacyChatPath, async (request, response) => {
        response.setHeader("Content-Type", "application/json");
        if (request.method !== "POST") {
          response.statusCode = 405;
          response.end(JSON.stringify({ message: "Only POST is accepted." }));
          return;
        }
        if (!apiKey) {
          response.statusCode = 503;
          response.end(JSON.stringify({ message: "Set OPENROUTER_API_KEY to enable live AI chat." }));
          return;
        }
        try {
          const rawBody = await readRequestBody(request);
          const parsed = JSON.parse(rawBody);
          const body = {
            model: typeof parsed.model === "string" && parsed.model.trim() ? parsed.model : model,
            messages: Array.isArray(parsed.messages) ? parsed.messages : []
          };
          const upstream = await fetch("https://openrouter.ai/api/v1/chat/completions", {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              "Authorization": `Bearer ${apiKey}`,
              "HTTP-Referer": "http://localhost",
              "X-Title": "Nimbus CRM Guide"
            },
            body: JSON.stringify(body)
          });
          response.statusCode = upstream.status;
          response.end(await upstream.text());
        } catch (error) {
          response.statusCode = 502;
          response.end(JSON.stringify({ message: error instanceof Error ? error.message : "Proxy failed." }));
        }
      });
    }
  };
}

function readRequestBody(request: NodeJS.ReadableStream): Promise<string> {
  const { promise, resolve, reject } = Promise.withResolvers<string>();
  const chunks: Buffer[] = [];
  request.on("data", (chunk: Buffer | string) => {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  });
  request.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")));
  request.on("error", reject);
  return promise;
}

type AgentBody = {
  model: string;
  messages: unknown[];
  tools?: unknown[];
  tool_choice?: unknown;
  temperature: number;
  max_tokens: number;
};

function normalizeAgentBody(value: unknown, fallbackModel: string): AgentBody {
  if (!isRecord(value) || !Array.isArray(value.messages)) {
    throw new Error("Invalid agent payload: messages array required.");
  }

  const body: AgentBody = {
    model: typeof value.model === "string" && value.model.trim().length > 0 ? value.model : fallbackModel,
    messages: value.messages,
    temperature: typeof value.temperature === "number" ? value.temperature : 0.4,
    max_tokens: typeof value.max_tokens === "number" ? value.max_tokens : 700
  };

  if (Array.isArray(value.tools)) {
    body.tools = value.tools;
  }
  if (value.tool_choice !== undefined) {
    body.tool_choice = value.tool_choice;
  }

  return body;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}
