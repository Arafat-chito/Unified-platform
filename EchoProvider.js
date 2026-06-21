export class EchoProvider {
  constructor({ id = "echo", name = "Echo Provider" } = {}) {
    this.id = id;
    this.name = name;
  }

  async complete({ agent, messages }) {
    const lastUserMessage = [...messages].reverse().find((message) => message.role === "user");
    const content = lastUserMessage?.content ?? "No context received.";

    return {
      content: `[${agent.name}] received: ${content}`
    };
  }
}
