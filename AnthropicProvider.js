export class AnthropicProvider {
  constructor({
    id = "anthropic",
    name = "Anthropic",
    apiKey,
    baseUrl = "https://api.anthropic.com/v1",
    anthropicVersion = "2023-06-01",
    defaultModel,
    defaultMaxTokens = 1200
  } = {}) {
    this.id = id;
    this.name = name;
    this.apiKey = apiKey;
    this.baseUrl = baseUrl.replace(/\/$/, "");
    this.anthropicVersion = anthropicVersion;
    this.defaultModel = defaultModel;
    this.defaultMaxTokens = defaultMaxTokens;
  }

  async complete({ agent, messages, signal }) {
    const apiKey = this.apiKey ?? process.env.ANTHROPIC_API_KEY;

    if (!apiKey) {
      throw new Error("ANTHROPIC_API_KEY is required for AnthropicProvider.");
    }

    const body = toAnthropicMessageBody({
      agent,
      messages,
      defaultModel: this.defaultModel,
      defaultMaxTokens: this.defaultMaxTokens
    });
    const response = await fetch(`${this.baseUrl}/messages`, {
      method: "POST",
      headers: {
        "x-api-key": apiKey,
        "anthropic-version": this.anthropicVersion,
        "Content-Type": "application/json"
      },
      body: JSON.stringify(body),
      signal
    });
    const json = await response.json().catch(() => ({}));

    if (!response.ok) {
      throw new Error(`Anthropic request failed (${response.status}): ${formatProviderError(json)}`);
    }

    return {
      content: extractAnthropicText(json),
      usage: json.usage,
      raw: json
    };
  }
}

export function toAnthropicMessageBody({
  agent,
  messages,
  defaultModel,
  defaultMaxTokens
}) {
  const system = messages
    .filter((message) => message.role === "system")
    .map((message) => message.content)
    .join("\n\n");
  const conversationMessages = mergeAdjacentMessages(
    messages
      .filter((message) => message.role !== "system")
      .map((message) => ({
        role: message.role === "assistant" ? "assistant" : "user",
        content: message.content
      }))
  );
  const body = {
    model: agent.model ?? defaultModel,
    max_tokens: agent.maxOutputTokens ?? defaultMaxTokens,
    system,
    messages: conversationMessages.length > 0
      ? conversationMessages
      : [{ role: "user", content: "Begin." }]
  };

  if (agent.temperature != null) {
    body.temperature = agent.temperature;
  }

  if (!body.model) {
    throw new Error(`Agent "${agent.id}" must define a model or AnthropicProvider needs defaultModel.`);
  }

  return body;
}

function mergeAdjacentMessages(messages) {
  const merged = [];

  for (const message of messages) {
    const previous = merged.at(-1);

    if (previous?.role === message.role) {
      previous.content = `${previous.content}\n\n${message.content}`;
    } else {
      merged.push({ ...message });
    }
  }

  return merged;
}

function extractAnthropicText(json) {
  const text = [];

  for (const block of json.content ?? []) {
    if (block.type === "text" && typeof block.text === "string") {
      text.push(block.text);
    }
  }

  const joined = text.join("\n").trim();

  if (!joined) {
    throw new Error("Anthropic response did not include text output.");
  }

  return joined;
}

function formatProviderError(json) {
  return json?.error?.message ?? JSON.stringify(json);
}
