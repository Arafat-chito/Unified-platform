import {
  assertNonEmptyString,
  assertPlainObject,
  clone,
  slugify
} from "./utils.js";

export class AgentRegistry {
  constructor({ agents = [] } = {}) {
    this.agents = new Map();

    for (const agent of agents) {
      this.register(agent);
    }
  }

  register(agent) {
    const normalized = normalizeAgent(agent);

    if (this.agents.has(normalized.id)) {
      throw new Error(`Agent "${normalized.id}" is already registered.`);
    }

    this.agents.set(normalized.id, normalized);
    return clone(normalized);
  }

  upsert(agent) {
    const normalized = normalizeAgent(agent);
    this.agents.set(normalized.id, normalized);
    return clone(normalized);
  }

  get(idOrName) {
    if (!idOrName) {
      return undefined;
    }

    const lookup = String(idOrName).trim();
    const byId = this.agents.get(lookup);

    if (byId) {
      return clone(byId);
    }

    const normalizedLookup = slugify(lookup.replace(/^@/, ""));

    for (const agent of this.agents.values()) {
      if (
        slugify(agent.id) === normalizedLookup ||
        slugify(agent.name) === normalizedLookup ||
        agent.aliases.some((alias) => slugify(alias) === normalizedLookup)
      ) {
        return clone(agent);
      }
    }

    return undefined;
  }

  require(idOrName) {
    const agent = this.get(idOrName);

    if (!agent) {
      throw new Error(`Unknown agent "${idOrName}".`);
    }

    return agent;
  }

  list() {
    return [...this.agents.values()].map(clone);
  }

  findMentions(content) {
    const text = String(content ?? "");
    const mentioned = [];

    for (const agent of this.agents.values()) {
      const names = [agent.name, agent.id, ...agent.aliases]
        .filter(Boolean)
        .map((value) => escapeRegExp(String(value).replace(/^@/, "")));
      const pattern = new RegExp(`(^|\\s)@(${names.join("|")})(?=\\b|\\s|$|[,.!?;:])`, "i");

      if (pattern.test(text)) {
        mentioned.push(clone(agent));
      }
    }

    return mentioned;
  }

  resolveMany(idsOrNames) {
    return idsOrNames.map((idOrName) => this.require(idOrName));
  }
}

export function normalizeAgent(agent) {
  assertPlainObject(agent, "agent");

  const name = String(agent.name ?? "").trim();
  assertNonEmptyString(name, "agent.name");

  const id = String(agent.id ?? slugify(name)).trim();
  assertNonEmptyString(id, "agent.id");

  const provider = String(agent.provider ?? "").trim();
  assertNonEmptyString(provider, "agent.provider");

  return {
    id,
    name,
    provider,
    model: agent.model ? String(agent.model).trim() : undefined,
    mission: agent.mission ? String(agent.mission).trim() : undefined,
    instructions: agent.instructions ? String(agent.instructions).trim() : undefined,
    tools: Array.isArray(agent.tools) ? [...agent.tools] : [],
    aliases: Array.isArray(agent.aliases) ? [...agent.aliases] : [],
    canMessageAgents: Boolean(agent.canMessageAgents),
    maxOutputTokens: agent.maxOutputTokens,
    temperature: agent.temperature,
    metadata: agent.metadata && typeof agent.metadata === "object" ? clone(agent.metadata) : {}
  };
}

function escapeRegExp(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
