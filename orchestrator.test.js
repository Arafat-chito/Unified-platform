import test from "node:test";
import assert from "node:assert/strict";

import {
  EchoProvider,
  createUnifiedEngine
} from "../src/index.js";

test("routes a user message to an explicitly mentioned agent", async () => {
  const engine = createTestEngine();
  const conversation = engine.createConversation({
    participants: ["architect", "builder"]
  });

  const result = await engine.sendMessage({
    conversationId: conversation.id,
    content: "@Builder please draft the implementation."
  });

  assert.equal(result.responses.length, 1);
  assert.equal(result.responses[0].sender.id, "builder");
});

test("roundtable mode asks each participant in order", async () => {
  const engine = createTestEngine();
  const conversation = engine.createConversation({
    participants: ["architect", "builder", "critic"]
  });

  const result = await engine.sendMessage({
    conversationId: conversation.id,
    content: "Review this plan.",
    mode: "roundtable"
  });

  assert.deepEqual(
    result.responses.map((message) => message.sender.id),
    ["architect", "builder", "critic"]
  );
});

test("agents that can message peers enqueue mentioned agents", async () => {
  const provider = {
    id: "scripted",
    async complete({ agent }) {
      if (agent.id === "architect") {
        return "I need implementation detail from @Builder.";
      }

      return "Builder here with implementation detail.";
    }
  };
  const engine = createUnifiedEngine({
    providers: [provider],
    agents: [
      {
        id: "architect",
        name: "Architect",
        provider: "scripted",
        canMessageAgents: true
      },
      {
        id: "builder",
        name: "Builder",
        provider: "scripted"
      }
    ]
  });
  const conversation = engine.createConversation({
    participants: ["architect", "builder"]
  });

  const result = await engine.sendMessage({
    conversationId: conversation.id,
    content: "@Architect start."
  });

  assert.deepEqual(
    result.responses.map((message) => message.sender.id),
    ["architect", "builder"]
  );
});

test("agent-to-agent routing respects the max turn limit", async () => {
  const provider = {
    id: "loop",
    async complete({ agent }) {
      return agent.id === "architect" ? "@Builder your turn." : "@Architect back to you.";
    }
  };
  const engine = createUnifiedEngine({
    providers: [provider],
    agents: [
      {
        id: "architect",
        name: "Architect",
        provider: "loop",
        canMessageAgents: true
      },
      {
        id: "builder",
        name: "Builder",
        provider: "loop",
        canMessageAgents: true
      }
    ]
  });
  const conversation = engine.createConversation({
    participants: ["architect", "builder"]
  });

  const result = await engine.sendMessage({
    conversationId: conversation.id,
    content: "@Architect start.",
    maxAgentTurns: 1
  });

  assert.equal(result.responses.length, 1);
  assert.equal(result.limitReached, true);
});

function createTestEngine() {
  return createUnifiedEngine({
    providers: [new EchoProvider()],
    agents: [
      {
        id: "architect",
        name: "Architect",
        provider: "echo",
        mission: "Designs architecture.",
        canMessageAgents: true
      },
      {
        id: "builder",
        name: "Builder",
        provider: "echo",
        mission: "Builds implementation steps."
      },
      {
        id: "critic",
        name: "Critic",
        provider: "echo",
        mission: "Finds risks."
      }
    ]
  });
}
