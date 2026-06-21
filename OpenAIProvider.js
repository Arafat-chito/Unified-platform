export class OpenAIProvider {
  constructor({
    id = "openai",
    name = "OpenAI",
    apiKey,
    baseUrl = "https://api.openai.com/v1",
    defaultModel,
    defaultMaxOutputTokens = 1200
  } = {}) {
    this.id = id;
    this.name = name;
    this.apiKey = apiKey;
    this.baseUrl = baseUrl.replace(/\/$/, "");
    this.defaultModel = defaultModel;
    this.defaultMaxOutputTokens = defaultMaxOutputTokens;
  }

  async complete({ agent, messages, signal }) {
    const apiKey = this.apiKey ?? process.env.OPENAI_API_KEY;

    if (!apiKey) {
      throw new Error("OPENAI_API_KEY is required for OpenAIProvider.");
    }

    const body = toOpenAIResponseBody({
      agent,
      messages,
      defaultModel: this.defaultModel,
      defaultMaxOutputTokens: this.defaultMaxOutputTokens
    });
    const response = await fetch(`${this.baseUrl}/responses`, {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${apiKey}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify(body),
      signal
    });
    const json = await response.json().catch(() => ({}));

    if (!response.ok) {
      throw new Error(`OpenAI request failed (${response.status}): ${formatProviderError(json)}`);
    }

    return {
      content: extractOpenAIText(json),
      usage: json.usage,
      raw: json
    };
  }
}

export function toOpenAIResponseBody({
  agent,
  messages,
  defaultModel,
  defaultMaxOutputTokens
}) {
  const instructions = messages
    .filter((message) => message.role === "system")
    .map((message) => message.content)
    .join("\n\n");
  const input = messages
    .filter((message) => message.role !== "system")
    .map((message) => ({
      role: message.role === "assistant" ? "assistant" : "user",
      content: [
        {
          type: "input_text",
          text: message.content
        }
      ]
    }));
  const body = {
    model: agent.model ?? defaultModel,
    instructions,
    input,
    max_output_tokens: agent.maxOutputTokens ?? defaultMaxOutputTokens
  };

  if (agent.temperature != null) {
    body.temperature = agent.temperature;
  }

  if (!body.model) {
    throw new Error(`Agent "${agent.id}" must define a model or OpenAIProvider needs defaultModel.`);
  }

  return body;
}

function extractOpenAIText(json) {
  if (typeof json.output_text === "string" && json.output_text.trim()) {
    return json.output_text;
  }

  const text = [];

  for (const item of json.output ?? []) {
    for (const content of item.content ?? []) {
      if (typeof content.text === "string") {
        text.push(content.text);
      }
    }
  }

  const joined = text.join("\n").trim();

  if (!joined) {
    throw new Error("OpenAI response did not include text output.");
  }

  return joined;
}

function formatProviderError(json) {
  return json?.error?.message ?? JSON.stringify(json);
}
