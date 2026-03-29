/** Cached token shape used by the auth/token port boundary. */
export interface CachedToken {
  accessToken: string;
  tokenType: string;
  expiresAtEpochMs: number;
}

/** Token persistence boundary. */
export interface TokenRepository {
  get(key: string): Promise<CachedToken | null>;
  save(key: string, token: CachedToken): Promise<void>;
  clear(key: string): Promise<void>;
}
