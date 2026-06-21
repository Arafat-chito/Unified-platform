import {
  EchoProvider,
  createUnifiedEngine
} from "../src/index.js";

const engine = createUnifiedEngine({
  providers: [new EchoProvider()],
  agents: [
    {
      id: "architect",
      name: "Architect",
      provider: "echo",
      model: "echo",
      mission: "Design the platform structure and identify major tradeoffs.",
      canMessageAgents: true
    },
    {
      id: "builder",
      name: "Builder",
      provider: "echo",
      model: "echo",
      mission: "Translate architecture into implementation steps."
    },
    {
      id: "critic",
      name: "Critic",
      provider: "echo",
      model: "echo",
      mission: "Find risks and missing safeguards."
    }
  ]
});

const conversation = engine.createConversation({
  title: "Unified platform core",
  participants: ["architect", "builder", "critic"]
});

const result = await engine.sendMessage({
  conversationId: conversation.id,
  content: "Review the first version of the unified agent platform core.",
  mode: "roundtable"
});

for (const response of result.responses) {
  console.log(`${response.sender.name}: ${response.content}`);
}
