import test from "node:test";
import assert from "node:assert/strict";

import { toAnthropicMessageBody } from "../src/providers/AnthropicProvider.js";
import { toOpenAIResponseBody } from "../src/providers/OpenAIProvider.js";

const agent = {
  id: "planner",
  name: "Planner",
  model: "model-a",
  maxOutputTokens: 500,
  temperature: 0.2
};

const messages = [
  {
    role: "system",
    content: "You are Planner."
  },
  {
    role: "user",
    content: "You: Build the plan."
  },
  {
    role: "assistant",
    content: "Planner: First draft."
  }
];

test("OpenAI adapter builds a Responses API request body", () => {
  const body = toOpenAIResponseBody({
    agent,
    messages,
    defaultModel: "fallback-model",
    defaultMaxOutputTokens: 1200
  });

  assert.equal(body.model, "model-a");
  assert.equal(body.instructions, "You are Planner.");
  assert.equal(body.max_output_tokens, 500);
  assert.equal(body.temperature, 0.2);
  assert.deepEqual(
    body.input.map((message) => message.role),
    ["user", "assistant"]
  );
});

test("Anthropic adapter builds a Messages API request body", () => {
  const body = toAnthropicMessageBody({
    agent,
    messages,
    defaultModel: "fallback-model",
    defaultMaxTokens: 1200
  });

  assert.equal(body.model, "model-a");
  assert.equal(body.system, "You are Planner.");
  assert.equal(body.max_tokens, 500);
  assert.equal(body.temperature, 0.2);
  assert.deepEqual(
    body.messages.map((message) => message.role),
    ["user", "assistant"]
  );
});
