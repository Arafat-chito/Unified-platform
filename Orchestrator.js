import { AgentRegistry } from "./AgentRegistry.js";
import { InMemoryStore } from "./InMemoryStore.js";
import { ProviderRegistry } from "./ProviderRegistry.js";
import { clone, uniqueBy } from "./utils.js";

const DEFAULT_LIMITS = {
  maxAgentTurns: 6,
  maxContextMessages: 30
};

export class Orchestrator {
  constructor({
    agents = new AgentRegistry(),
    providers = new ProviderRegistry(),
    store = new InMemoryStore(),
    limits = {}
  } = {}) {
    this.agents = agents instanceof AgentRegistry ? agents : new AgentRegistry({ agents });
    this.providers = providers instanceof ProviderRegistry ? providers : new ProviderRegistry({ providers });
    this.store = store;
    this.limits = { ...DEFAULT_LIMITS, ...limits };
  }

  createConversation(input = {}) {
    const participants = input.participants
      ? this.agents.resolveMany(input.participants).map((agent) => agent.id)
      : [];

    return this.store.createConversation({
      ...input,
      participants
    });
  }

  getConversation(id) {
    return this.store.getConversation(id);
  }

  listConversations() {
    return this.store.listConversations();
  }

  async sendMessage({
    conversationId,
    content,
    from = { type: "user", id: "user", name: "You" },
    to,
    mode = "auto",
    maxAgentTurns = this.limits.maxAgentTurns,
    signal
  }) {
    const conversation = this.store.requireConversation(conversationId);
    const inputMessage = this.store.appendMessage(conversation.id, {
      role: "user",
      content,
      sender: from
    });

    const queue = this.resolveInitialTargets({ conversation, content, to, mode });
    const responses = [];
    const completedAgentIds = new Set();
    let limitReached = false;

    while (queue.length > 0) {
      if (responses.length >= maxAgentTurns) {
        limitReached = true;
        break;
      }

      const agent = queue.shift();
      completedAgentIds.add(agent.id);

      const message = await this.runAgentTurn({
        conversationId: conversation.id,
        agent,
        signal
      });

      responses.push(message);

      if (agent.canMessageAgents) {
        const mentionedAgents = this.agents.findMentions(message.content)
          .filter((mentionedAgent) => mentionedAgent.id !== agent.id)
          .filter((mentionedAgent) => !completedAgentIds.has(mentionedAgent.id))
          .filter((mentionedAgent) => !queue.some((queuedAgent) => queuedAgent.id === mentionedAgent.id));

        queue.push(...mentionedAgents);
      }
    }

    return {
      conversation: this.store.getConversation(conversation.id),
      input: inputMessage,
      responses,
      limitReached
    };
  }

  resolveInitialTargets({ conversation, content, to, mode }) {
    if (to) {
      const targets = Array.isArray(to) ? to : [to];
      return this.agents.resolveMany(targets);
    }

    if (mode === "roundtable") {
      return this.resolveParticipants(conversation);
    }

    const mentions = this.agents.findMentions(content);

    if (mentions.length > 0) {
      return mentions;
    }

    const participants = this.resolveParticipants(conversation);

    if (participants.length > 0) {
      return mode === "all" ? participants : [participants[0]];
    }

    const allAgents = this.agents.list();
    return mode === "all" ? allAgents : allAgents.slice(0, 1);
  }

  resolveParticipants(conversation) {
    const participants = conversation.participants ?? [];
    return uniqueBy(this.agents.resolveMany(participants), (agent) => agent.id);
  }

  async runAgentTurn({ conversationId, agent, signal }) {
    const provider = this.providers.require(agent.provider);
    const conversation = this.store.requireConversation(conversationId);
    const contextMessages = conversation.messages.slice(-this.limits.maxContextMessages);
    const messages = buildAgentPromptMessages({ agent, messages: contextMessages });
    const output = await provider.complete({
      agent: clone(agent),
      messages,
      conversation: clone({
        ...conversation,
        messages: contextMessages
      }),
      signal
    });
    const normalizedOutput = normalizeProviderOutput(output);

    return this.store.appendMessage(conversationId, {
      role: "agent",
      content: normalizedOutput.content,
      sender: {
        type: "agent",
        id: agent.id,
        name: agent.name
      },
      metadata: {
        provider: agent.provider,
        model: agent.model,
        usage: normalizedOutput.usage,
        raw: normalizedOutput.raw
      }
    });
  }
}

export function createUnifiedEngine({ agents = [], providers = [], store, limits } = {}) {
  return new Orchestrator({
    agents: new AgentRegistry({ agents }),
    providers: new ProviderRegistry({ providers }),
    store: store ?? new InMemoryStore(),
    limits
  });
}

export function buildAgentPromptMessages({ agent, messages }) {
  const systemPrompt = [
    `You are ${agent.name}, an AI agent inside a shared multi-agent workspace.`,
    agent.mission ? `Mission: ${agent.mission}` : undefined,
    agent.instructions,
    agent.tools.length > 0 ? `Available tool labels: ${agent.tools.join(", ")}.` : undefined,
    agent.canMessageAgents
      ? "You may request another agent by mentioning them as @AgentName when their role is needed."
      : "Do not delegate to other agents unless the user explicitly asks.",
    "Keep responses focused on your assigned role and the current task."
  ]
    .filter(Boolean)
    .join("\n\n");

  return [
    {
      role: "system",
      content: systemPrompt
    },
    ...messages.map((message) => ({
      role: mapMessageRoleForAgent(message, agent),
      content: formatTranscriptMessage(message)
    }))
  ];
}

function mapMessageRoleForAgent(message, agent) {
  if (message.role === "system") {
    return "system";
  }

  if (message.sender?.type === "agent" && message.sender.id === agent.id) {
    return "assistant";
  }

  return "user";
}

function formatTranscriptMessage(message) {
  const senderName = message.sender?.name ?? message.sender?.id ?? message.role;
  return `${senderName}: ${message.content}`;
}

function normalizeProviderOutput(output) {
  if (typeof output === "string") {
    return { content: output };
  }

  if (!output || typeof output !== "object") {
    throw new TypeError("Provider output must be a string or an object.");
  }

  if (typeof output.content !== "string" || output.content.trim().length === 0) {
    throw new TypeError("Provider output content must be a non-empty string.");
  }

  return {
    content: output.content,
    usage: output.usage,
    raw: output.raw
  };
}
