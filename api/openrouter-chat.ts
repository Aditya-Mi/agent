import type { IncomingMessage, ServerResponse } from "node:http";

const defaultOpenRouterModel = "xiaomi/mimo-v2.5";
const openRouterUrl = "https://openrouter.ai/api/v1/chat/completions";

type OpenRouterBody = {
  model: string;
  messages: Array<{ role: string; content: string }>;
  response_format?: unknown;
};

export default async function handler(request: IncomingMessage, response: ServerResponse): Promise<void> {
  response.setHeader("Content-Type", "application/json");

  if (request.method !== "POST") {
    response.statusCode = 405;
    response.end(JSON.stringify({ message: "OpenRouter chat proxy only accepts POST requests." }));
    return;
  }

  const apiKey = process.env.OPENROUTER_API_KEY?.trim();
  if (!apiKey) {
    response.statusCode = 503;
    response.end(JSON.stringify({ message: "Set OPENROUTER_API_KEY in Vercel to enable live AI chat." }));
    return;
  }

  try {
    const rawBody = await readRequestBody(request);
    const body = normalizeOpenRouterBody(JSON.parse(rawBody));
    const openRouterResponse = await fetch(openRouterUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${apiKey}`,
        "HTTP-Referer": request.headers.host ? `https://${request.headers.host}` : "https://vercel.app",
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
}

async function readRequestBody(request: IncomingMessage): Promise<string> {
  const chunks: Buffer[] = [];

  for await (const chunk of request) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  }

  return Buffer.concat(chunks).toString("utf8");
}

function normalizeOpenRouterBody(value: unknown): OpenRouterBody {
  if (!isRecord(value) || !Array.isArray(value.messages)) {
    throw new Error("Invalid OpenRouter chat payload.");
  }

  const body: OpenRouterBody = {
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

  if (isRecord(value.response_format)) {
    body.response_format = value.response_format;
  }

  return body;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}
