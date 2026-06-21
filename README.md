# Unified Engine Core

Unified Engine is the core orchestration layer for a single workspace where humans and AI agents can collaborate across model providers.

This first core gives you:

- Agent registry with role, provider, model, instructions, tools, and communication permissions.
- Provider registry with a shared `complete()` contract.
- In-memory conversation store.
- Orchestrator that routes messages by `@mention`, selected participants, or roundtable mode.
- Agent-to-agent queuing through `@AgentName` mentions with turn limits.
- Dependency-free provider adapters for OpenAI Responses API, Anthropic Messages API, and local echo testing.

## Quick Start

```sh
npm test
npm run example
npm run playground
```

If you do not have `npm` installed, the core itself has no third-party runtime dependencies. You can run it directly with any Node 18.17+ binary:

```sh
node --test
node examples/basic-roundtable.js
node src/server/playground.js
```

The browser playground runs at:

```txt
http://localhost:8787
```

Set a custom port with `PORT=3000 node src/server/playground.js`.

## Core Shape

```js
import {
  createUnifiedEngine,
  EchoProvider
} from "./src/index.js";

const engine = createUnifiedEngine({
  providers: [new EchoProvider()],
  agents: [
    {
      id: "architect",
      name: "Architect",
      provider: "echo",
      model: "echo",
      mission: "Designs system structure and tradeoffs.",
      canMessageAgents: true
    },
    {
      id: "critic",
      name: "Critic",
      provider: "echo",
      model: "echo",
      mission: "Finds risks, gaps, and weak assumptions."
    }
  ]
});

const conversation = engine.createConversation({
  title: "Platform Core",
  participants: ["architect", "critic"]
});

const result = await engine.sendMessage({
  conversationId: conversation.id,
  content: "Let's review the first orchestration design.",
  mode: "roundtable"
});

console.log(result.responses.map((message) => message.content));
```

## Provider Adapters

The real provider adapters use `fetch` and environment variables:

- `OPENAI_API_KEY` for `OpenAIProvider`.
- `ANTHROPIC_API_KEY` for `AnthropicProvider`.

OpenAI uses the [Responses API](https://developers.openai.com/api/reference/resources/responses/methods/create). Anthropic uses the [Messages API](https://platform.claude.com/docs/en/api/messages).

```js
import {
  createUnifiedEngine,
  OpenAIProvider,
  AnthropicProvider
} from "./src/index.js";

const engine = createUnifiedEngine({
  providers: [
    new OpenAIProvider({ defaultModel: "gpt-5.2" }),
    new AnthropicProvider({ defaultModel: "claude-sonnet-4-5" })
  ],
  agents: [
    {
      id: "planner",
      name: "Planner",
      provider: "openai",
      mission: "Breaks goals into ordered plans."
    },
    {
      id: "reviewer",
      name: "Reviewer",
      provider: "anthropic",
      mission: "Challenges the plan and finds missing details."
    }
  ]
});
```

## Next Core Additions

Good next steps are persistent storage, streaming events, tool permissions, a web API, and a UI shell.
