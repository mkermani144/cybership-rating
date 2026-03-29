/** Clock boundary for deterministic auth tests. */
export interface Clock {
  now(): number;
}
