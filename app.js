const state = {
  agents: [],
  providers: [],
  conversations: [],
  selectedConversationId: null,
  selectedConversation: null,
  sending: false
};

const elements = {
  refreshButton: document.querySelector("#refreshButton"),
  newConversationButton: document.querySelector("#newConversationButton"),
  conversationList: document.querySelector("#conversationList"),
  agentList: document.querySelector("#agentList"),
  providerSelect: document.querySelector("#providerSelect"),
  providerStrip: document.querySelector("#providerStrip"),
  conversationTitle: document.querySelector("#conversationTitle"),
  modeSelect: document.querySelector("#modeSelect"),
  targetSelect: document.querySelector("#targetSelect"),
  messages: document.querySelector("#messages"),
  messageForm: document.querySelector("#messageForm"),
  messageInput: document.querySelector("#messageInput"),
  sendButton: document.querySelector("#sendButton"),
  statusText: document.querySelector("#statusText"),
  toggleAgentForm: document.querySelector("#toggleAgentForm"),
  agentForm: document.querySelector("#agentForm")
};

elements.refreshButton.addEventListener("click", () => loadState());
elements.newConversationButton.addEventListener("click", () => createConversation());
elements.messageForm.addEventListener("submit", onSendMessage);
elements.agentForm.addEventListener("submit", onCreateAgent);
elements.toggleAgentForm.addEventListener("click", () => {
  const isHidden = elements.agentForm.hidden;
  elements.agentForm.hidden = !isHidden;
  elements.toggleAgentForm.setAttribute("aria-expanded", String(isHidden));
});

await loadState();

async function loadState() {
  setStatus("Loading workspace...");
  const data = await api("/api/state");

  state.agents = data.agents;
  state.providers = data.providers;
  state.conversations = data.conversations;
  state.selectedConversationId = state.selectedConversationId ?? data.conversations[0]?.id ?? null;

  if (state.selectedConversationId) {
    await loadConversation(state.selectedConversationId, { silent: true });
  }

  render();
  setStatus("");
}

async function loadConversation(conversationId, { silent = false } = {}) {
  if (!silent) {
    setStatus("Opening session...");
  }

  const data = await api(`/api/conversations/${conversationId}`);
  state.selectedConversationId = conversationId;
  state.selectedConversation = data.conversation;
  render();

  if (!silent) {
    setStatus("");
  }
}

async function createConversation() {
  setStatus("Creating session...");
  const title = `Session ${state.conversations.length + 1}`;
  const data = await api("/api/conversations", {
    method: "POST",
    body: {
      title,
      participants: state.agents.map((agent) => agent.id)
    }
  });

  state.conversations = data.state.conversations;
  state.selectedConversationId = data.conversation.id;
  state.selectedConversation = data.conversation;
  render();
  setStatus("New session ready.");
}

async function onSendMessage(event) {
  event.preventDefault();

  if (state.sending) {
    return;
  }

  const content = elements.messageInput.value.trim();

  if (!content) {
    return;
  }

  if (!state.selectedConversationId) {
    await createConversation();
  }

  state.sending = true;
  elements.sendButton.disabled = true;
  elements.messageInput.disabled = true;
  setStatus("Agents are responding...");

  try {
    const target = elements.targetSelect.value;
    const result = await api(`/api/conversations/${state.selectedConversationId}/messages`, {
      method: "POST",
      body: {
        content,
        mode: elements.modeSelect.value,
        to: target || undefined,
        maxAgentTurns: 8
      }
    });

    elements.messageInput.value = "";
    state.selectedConversation = result.conversation;
    state.conversations = [
      summarizeConversation(result.conversation),
      ...state.conversations.filter((conversation) => conversation.id !== result.conversation.id)
    ];
    render();
    setStatus(result.limitReached ? "Turn limit reached for this message." : "");
  } catch (error) {
    setStatus(error.message, true);
  } finally {
    state.sending = false;
    elements.sendButton.disabled = false;
    elements.messageInput.disabled = false;
    elements.messageInput.focus();
  }
}

async function onCreateAgent(event) {
  event.preventDefault();
  const formData = new FormData(elements.agentForm);
  const payload = Object.fromEntries(formData.entries());

  setStatus("Creating agent...");

  try {
    const data = await api("/api/agents", {
      method: "POST",
      body: {
        ...payload,
        canMessageAgents: formData.has("canMessageAgents")
      }
    });

    state.agents = data.state.agents;
    state.providers = data.state.providers;
    state.conversations = data.state.conversations;
    elements.agentForm.reset();
    render();
    setStatus(`${data.agent.name} is available. New sessions will include this agent.`);
  } catch (error) {
    setStatus(error.message, true);
  }
}

function render() {
  renderProviders();
  renderConversations();
  renderAgents();
  renderTargetSelect();
  renderMessages();
}

function renderProviders() {
  elements.providerStrip.replaceChildren(
    ...state.providers.map((provider) => {
      const pill = document.createElement("span");
      pill.className = "provider-pill";
      pill.textContent = provider.name;
      return pill;
    })
  );

  elements.providerSelect.replaceChildren(
    ...state.providers.map((provider) => {
      const option = document.createElement("option");
      option.value = provider.id;
      option.textContent = provider.name;
      return option;
    })
  );
}

function renderConversations() {
  if (state.conversations.length === 0) {
    const empty = document.createElement("p");
    empty.className = "session-meta";
    empty.textContent = "No sessions yet.";
    elements.conversationList.replaceChildren(empty);
    return;
  }

  elements.conversationList.replaceChildren(
    ...state.conversations.map((conversation) => {
      const button = document.createElement("button");
      button.className = `session-item${conversation.id === state.selectedConversationId ? " active" : ""}`;
      button.type = "button";
      button.addEventListener("click", () => loadConversation(conversation.id));

      const title = document.createElement("span");
      title.className = "session-title";
      title.textContent = conversation.title;

      const meta = document.createElement("span");
      meta.className = "session-meta";
      meta.textContent = `${conversation.messageCount} messages`;

      button.append(title, meta);
      return button;
    })
  );
}

function renderAgents() {
  elements.agentList.replaceChildren(
    ...state.agents.map((agent) => {
      const item = document.createElement("article");
      item.className = "agent-item";

      const header = document.createElement("div");
      header.className = "agent-header";

      const name = document.createElement("span");
      name.className = "agent-name";
      name.textContent = agent.name;

      const provider = document.createElement("span");
      provider.className = "provider-pill";
      provider.textContent = agent.provider;

      const meta = document.createElement("div");
      meta.className = "agent-meta";
      meta.textContent = agent.canMessageAgents ? "Can call peers" : "Direct responder";

      const mission = document.createElement("div");
      mission.className = "agent-mission";
      mission.textContent = agent.mission || "No mission set.";

      header.append(name, provider);
      item.append(header, meta, mission);
      return item;
    })
  );
}

function renderTargetSelect() {
  const current = elements.targetSelect.value;
  const options = [
    optionElement("", "No direct target"),
    ...state.agents.map((agent) => optionElement(agent.id, `@${agent.name}`))
  ];

  elements.targetSelect.replaceChildren(...options);
  elements.targetSelect.value = state.agents.some((agent) => agent.id === current) ? current : "";
}

function renderMessages() {
  const conversation = state.selectedConversation;
  elements.conversationTitle.textContent = conversation?.title ?? "No session selected";

  if (!conversation || conversation.messages.length === 0) {
    const empty = document.createElement("div");
    empty.className = "empty-state";

    const title = document.createElement("h3");
    title.textContent = "Start with a message.";

    const copy = document.createElement("p");
    copy.textContent = "Try roundtable mode for a multi-agent pass, or mention @Architect, @Builder, or @Critic.";

    empty.append(title, copy);
    elements.messages.replaceChildren(empty);
    return;
  }

  const nodes = conversation.messages.map((message) => {
    const article = document.createElement("article");
    article.className = `message ${message.sender?.type ?? message.role}`;

    const meta = document.createElement("div");
    meta.className = "message-meta";
    meta.textContent = `${message.sender?.name ?? message.role} · ${formatTime(message.createdAt)}`;

    const body = document.createElement("div");
    body.className = "message-body";
    body.textContent = message.content;

    article.append(meta, body);
    return article;
  });

  elements.messages.replaceChildren(...nodes);
  elements.messages.scrollTop = elements.messages.scrollHeight;
}

function optionElement(value, label) {
  const option = document.createElement("option");
  option.value = value;
  option.textContent = label;
  return option;
}

function summarizeConversation(conversation) {
  return {
    id: conversation.id,
    title: conversation.title,
    participants: conversation.participants,
    metadata: conversation.metadata,
    createdAt: conversation.createdAt,
    updatedAt: conversation.updatedAt,
    messageCount: conversation.messages.length
  };
}

async function api(path, { method = "GET", body } = {}) {
  const response = await fetch(path, {
    method,
    headers: body ? { "Content-Type": "application/json" } : undefined,
    body: body ? JSON.stringify(body) : undefined
  });
  const data = await response.json();

  if (!response.ok) {
    throw new Error(data.error || `Request failed with ${response.status}`);
  }

  return data;
}

function setStatus(message, isError = false) {
  elements.statusText.textContent = message;
  elements.statusText.classList.toggle("error", isError);
}

function formatTime(value) {
  return new Intl.DateTimeFormat(undefined, {
    hour: "2-digit",
    minute: "2-digit"
  }).format(new Date(value));
}
