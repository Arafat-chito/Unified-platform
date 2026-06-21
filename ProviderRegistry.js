import { assertNonEmptyString, clone } from "./utils.js";

export class ProviderRegistry {
  constructor({ providers = [] } = {}) {
    this.providers = new Map();

    for (const provider of providers) {
      this.register(provider);
    }
  }

  register(provider) {
    assertProvider(provider);

    if (this.providers.has(provider.id)) {
      throw new Error(`Provider "${provider.id}" is already registered.`);
    }

    this.providers.set(provider.id, provider);
    return provider;
  }

  upsert(provider) {
    assertProvider(provider);
    this.providers.set(provider.id, provider);
    return provider;
  }

  get(id) {
    return this.providers.get(id);
  }

  require(id) {
    const provider = this.get(id);

    if (!provider) {
      throw new Error(`Unknown provider "${id}".`);
    }

    return provider;
  }

  list() {
    return [...this.providers.values()].map((provider) => clone({
      id: provider.id,
      name: provider.name ?? provider.id
    }));
  }
}

function assertProvider(provider) {
  if (!provider || typeof provider !== "object") {
    throw new TypeError("provider must be an object.");
  }

  assertNonEmptyString(provider.id, "provider.id");

  if (typeof provider.complete !== "function") {
    throw new TypeError(`Provider "${provider.id}" must expose complete(input).`);
  }
}
