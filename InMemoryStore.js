import {
  assertNonEmptyString,
  clone,
  createId
} from "./utils.js";

export class InMemoryStore {
  constructor() {
    this.conversations = new Map();
  }

  createConversation({ title = "Untitled conversation", participants = [], metadata = {} } = {}) {
    const now = new Date().toISOString();
    const conversation = {
      id: createId("conv"),
      title,
      participants: [...participants],
      metadata: clone(metadata),
      createdAt: now,
      updatedAt: now,
      messages: []
    };

    this.conversations.set(conversation.id, conversation);
    return clone(conversation);
  }

  getConversation(id) {
    const conversation = this.conversations.get(id);
    return conversation ? clone(conversation) : undefined;
  }

  listConversations() {
    return [...this.conversations.values()]
      .map((conversation) => ({
        id: conversation.id,
        title: conversation.title,
        participants: [...conversation.participants],
        metadata: clone(conversation.metadata),
        createdAt: conversation.createdAt,
        updatedAt: conversation.updatedAt,
        messageCount: conversation.messages.length
      }))
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }

  requireConversation(id) {
    const conversation = this.conversations.get(id);

    if (!conversation) {
      throw new Error(`Unknown conversation "${id}".`);
    }

    return conversation;
  }

  appendMessage(conversationId, message) {
    const conversation = this.requireConversation(conversationId);
    const normalized = normalizeMessage(message);

    conversation.messages.push(normalized);
    conversation.updatedAt = normalized.createdAt;

    return clone(normalized);
  }

  listMessages(conversationId) {
    return clone(this.requireConversation(conversationId).messages);
  }
}

export function normalizeMessage(message) {
  if (!message || typeof message !== "object" || Array.isArray(message)) {
    throw new TypeError("message must be an object.");
  }

  assertNonEmptyString(message.role, "message.role");
  assertNonEmptyString(message.content, "message.content");

  const now = new Date().toISOString();

  return {
    id: message.id ?? createId("msg"),
    role: message.role,
    content: message.content,
    sender: normalizeSender(message.sender),
    visibility: message.visibility ?? "shared",
    createdAt: message.createdAt ?? now,
    metadata: message.metadata && typeof message.metadata === "object" ? clone(message.metadata) : {}
  };
}

function normalizeSender(sender = { type: "system", id: "system", name: "System" }) {
  return {
    type: sender.type ?? "system",
    id: sender.id ?? sender.name ?? "system",
    name: sender.name ?? sender.id ?? "System"
  };
}
