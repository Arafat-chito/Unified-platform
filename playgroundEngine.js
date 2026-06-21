import fs from "node:fs";
import path from "node:path";

import {
  AnthropicProvider,
  EchoProvider,
  OpenAIProvider,
  createUnifiedEngine
} from "../index.js";

const DEFAULT_AGENTS_PATH = path.resolve("configs/agents.example.json");

export function createPlaygroundEngine({
  agentsPath = DEFAULT_AGENTS_PATH,
  env = process.env
} = {}) {
  const providers = [new EchoProvider()];

  if (env.OPENAI_API_KEY) {
    providers.push(new OpenAIProvider({
      defaultModel: env.OPENAI_DEFAULT_MODEL
    }));
  }

  if (env.ANTHROPIC_API_KEY) {
    providers.push(new AnthropicProvider({
      defaultModel: env.ANTHROPIC_DEFAULT_MODEL
    }));
  }

  const agents = loadAgents(agentsPath);
  const engine = createUnifiedEngine({
    providers,
    agents,
    limits: {
      maxAgentTurns: 8,
      maxContextMessages: 40
    }
  });
  const conversation = engine.createConversation({
    title: "Playground Session",
    participants: agents.map((agent) => agent.id)
  });

  return {
    engine,
    initialConversationId: conversation.id
  };
}

function loadAgents(agentsPath) {
  const raw = fs.readFileSync(agentsPath, "utf8");
  const agents = JSON.parse(raw);

  if (!Array.isArray(agents)) {
    throw new Error(`${agentsPath} must contain an array of agent definitions.`);
  }

  return agents;
}
