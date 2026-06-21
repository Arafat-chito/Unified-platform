import fs from "node:fs/promises";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { createPlaygroundEngine } from "./playgroundEngine.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const publicDir = path.resolve(__dirname, "../../public");
const port = Number(process.env.PORT ?? 8787);
const host = process.env.HOST ?? "127.0.0.1";
const { engine } = createPlaygroundEngine();

const server = http.createServer(async (request, response) => {
  try {
    if (request.url?.startsWith("/api/")) {
      await handleApi(request, response);
      return;
    }

    await serveStatic(request, response);
  } catch (error) {
    sendJson(response, statusForError(error), {
      error: error.message ?? "Unknown server error"
    });
  }
});

server.listen(port, host, () => {
  console.log(`Unified Engine playground running at http://${host}:${port}`);
});

async function handleApi(request, response) {
  const url = new URL(request.url, `http://${request.headers.host}`);
  const method = request.method ?? "GET";

  if (method === "GET" && url.pathname === "/api/state") {
    sendJson(response, 200, serializeState());
    return;
  }

  if (method === "GET" && url.pathname === "/api/agents") {
    sendJson(response, 200, { agents: engine.agents.list() });
    return;
  }

  if (method === "POST" && url.pathname === "/api/agents") {
    const body = await readJson(request);
    const agent = engine.agents.register({
      id: body.id,
      name: body.name,
      provider: body.provider,
      model: body.model,
      mission: body.mission,
      instructions: body.instructions,
      aliases: splitList(body.aliases),
      tools: splitList(body.tools),
      canMessageAgents: Boolean(body.canMessageAgents)
    });

    sendJson(response, 201, { agent, state: serializeState() });
    return;
  }

  if (method === "GET" && url.pathname === "/api/conversations") {
    sendJson(response, 200, { conversations: engine.listConversations() });
    return;
  }

  if (method === "POST" && url.pathname === "/api/conversations") {
    const body = await readJson(request);
    const agentIds = Array.isArray(body.participants) && body.participants.length > 0
      ? body.participants
      : engine.agents.list().map((agent) => agent.id);
    const conversation = engine.createConversation({
      title: body.title || "Untitled Session",
      participants: agentIds
    });

    sendJson(response, 201, { conversation, state: serializeState() });
    return;
  }

  const conversationMatch = url.pathname.match(/^\/api\/conversations\/([^/]+)$/);

  if (method === "GET" && conversationMatch) {
    const conversation = engine.getConversation(conversationMatch[1]);

    if (!conversation) {
      throw Object.assign(new Error("Conversation not found."), { statusCode: 404 });
    }

    sendJson(response, 200, { conversation });
    return;
  }

  const messageMatch = url.pathname.match(/^\/api\/conversations\/([^/]+)\/messages$/);

  if (method === "POST" && messageMatch) {
    const body = await readJson(request);
    const result = await engine.sendMessage({
      conversationId: messageMatch[1],
      content: body.content,
      mode: body.mode || "auto",
      to: body.to || undefined,
      maxAgentTurns: body.maxAgentTurns || undefined
    });

    sendJson(response, 201, result);
    return;
  }

  throw Object.assign(new Error("Route not found."), { statusCode: 404 });
}

function serializeState() {
  return {
    agents: engine.agents.list(),
    providers: engine.providers.list(),
    conversations: engine.listConversations()
  };
}

async function serveStatic(request, response) {
  const url = new URL(request.url, `http://${request.headers.host}`);
  const requestedPath = url.pathname === "/" ? "/index.html" : decodeURIComponent(url.pathname);
  const filePath = path.normalize(path.join(publicDir, requestedPath));

  if (filePath !== publicDir && !filePath.startsWith(`${publicDir}${path.sep}`)) {
    throw Object.assign(new Error("Forbidden."), { statusCode: 403 });
  }

  try {
    const file = await fs.readFile(filePath);
    response.writeHead(200, {
      "Content-Type": contentTypeFor(filePath),
      "Cache-Control": "no-store"
    });
    response.end(file);
  } catch (error) {
    if (error.code === "ENOENT") {
      const fallback = await fs.readFile(path.join(publicDir, "index.html"));
      response.writeHead(200, {
        "Content-Type": "text/html; charset=utf-8",
        "Cache-Control": "no-store"
      });
      response.end(fallback);
      return;
    }

    throw error;
  }
}

async function readJson(request) {
  const chunks = [];

  for await (const chunk of request) {
    chunks.push(chunk);
  }

  const raw = Buffer.concat(chunks).toString("utf8");

  if (!raw.trim()) {
    return {};
  }

  return JSON.parse(raw);
}

function sendJson(response, statusCode, payload) {
  response.writeHead(statusCode, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store"
  });
  response.end(JSON.stringify(payload, null, 2));
}

function splitList(value) {
  if (Array.isArray(value)) {
    return value;
  }

  if (typeof value !== "string") {
    return [];
  }

  return value
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
}

function statusForError(error) {
  if (error instanceof SyntaxError) {
    return 400;
  }

  return error.statusCode ?? 500;
}

function contentTypeFor(filePath) {
  const extension = path.extname(filePath);

  if (extension === ".css") {
    return "text/css; charset=utf-8";
  }

  if (extension === ".js") {
    return "text/javascript; charset=utf-8";
  }

  if (extension === ".json") {
    return "application/json; charset=utf-8";
  }

  if (extension === ".svg") {
    return "image/svg+xml";
  }

  return "text/html; charset=utf-8";
}
