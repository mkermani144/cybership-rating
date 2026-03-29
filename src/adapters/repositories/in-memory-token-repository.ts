import type { CachedToken, TokenRepository } from "../../domain/ports/token-repository.js";

/** Token repository adapter backed by memory. */
export class InMemoryTokenRepository implements TokenRepository {
  private readonly tokens = new Map<string, CachedToken>();

  public async get(key: string): Promise<CachedToken | null> {
    return this.tokens.get(key) ?? null;
  }

  public async save(key: string, token: CachedToken): Promise<void> {
    this.tokens.set(key, token);
  }

  public async clear(key: string): Promise<void> {
    this.tokens.delete(key);
  }
}
