import { defineConfig, loadEnv } from "vite";
import type { Plugin } from "vite";
import react from "@vitejs/plugin-react";

const openRouterChatPath = "/api/openrouter-chat";
const defaultOpenRouterModel = "xiaomi/mimo-v2.5";

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "");

  return {
    plugins: [react(), openRouterChatProxy(env.OPENROUTER_API_KEY)]
  };
});

function openRouterChatProxy(openRouterApiKey: string | undefined): Plugin {
  const apiKey = openRouterApiKey?.trim();
  return {
    name: "openrouter-chat-proxy",
    configureServer(server) {
      server.middlewares.use(openRouterChatPath, async (request, response) => {
        response.setHeader("Content-Type", "application/json");

        if (request.method !== "POST") {
          response.statusCode = 405;
          response.end(JSON.stringify({ message: "OpenRouter chat proxy only accepts POST requests." }));
          return;
        }

        if (!apiKey) {
          response.statusCode = 503;
          response.end(JSON.stringify({ message: "Set OPENROUTER_API_KEY on the dev server to enable live AI chat." }));
          return;
        }

        try {
          const rawBody = await readRequestBody(request);
          const body = normalizeOpenRouterBody(JSON.parse(rawBody));
          const openRouterResponse = await fetch("https://openrouter.ai/api/v1/chat/completions", {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              "Authorization": `Bearer ${apiKey}`,
              "HTTP-Referer": "http://localhost",
              "X-Title": "Nimbus CRM Guide"
            },
            body: JSON.stringify(body)
          });

          response.statusCode = openRouterResponse.status;
          response.end(await openRouterResponse.text());
        } catch (error) {
          response.statusCode = 502;
          response.end(JSON.stringify({
            message: error instanceof Error ? error.message : "OpenRouter chat proxy failed."
          }));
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

function normalizeOpenRouterBody(value: unknown): {
  model: string;
  messages: Array<{ role: string; content: string }>;
} {
  if (!isRecord(value) || !Array.isArray(value.messages)) {
    throw new Error("Invalid OpenRouter chat payload.");
  }

  return {
    model: typeof value.model === "string" && value.model.trim().length > 0 ? value.model : defaultOpenRouterModel,
    messages: value.messages.map((message) => {
      if (!isRecord(message) || typeof message.role !== "string" || typeof message.content !== "string") {
        throw new Error("Invalid OpenRouter chat message.");
      }

      return {
        role: message.role,
        content: message.content
      };
    })
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}
