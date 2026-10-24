import memoize, { type CacheItem } from "memoize";
import { Value } from "@sinclair/typebox/value";
import { Roots } from "./merkle";

export class RootsCache {
  private static cache = new Map<string, CacheItem<Promise<Roots>>>();

  static async fetch(url: string, pat: string): Promise<Roots> {
    const res = await fetch(url, {
      headers: {
        authorization: `Bearer ${pat}`,
        accept: "application/vnd.github.raw+json",
        "x-github-api-version": "2022-11-28",
      },
    });
    if (!res.ok) {
      throw new Error(`roots fetch: HTTP ${res.status}`);
    }
    return Value.Decode(Roots, await res.json());
  }

  // memoize caches the in-flight promise; a rejection must evict itself or
  // the failure would be served from cache until the TTL lapses.
  static get = memoize(
    async (url: string, pat: string): Promise<Roots> => {
      try {
        return await RootsCache.fetch(url, pat);
      } catch (err) {
        RootsCache.cache.delete(url);
        throw err;
      }
    },
    { maxAge: 60_000, cache: RootsCache.cache },
  );

  static clear(): void {
    RootsCache.cache.clear();
  }
}
