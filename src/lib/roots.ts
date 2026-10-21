import memoize, { type CacheItem } from "memoize";
import { Value } from "@sinclair/typebox/value";
import { Roots } from "./claim";

const rootsCache = new Map<string, CacheItem<Promise<Roots>>>();

export const fetchRoots = async (url: string, pat: string): Promise<Roots> => {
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
};

// memoize caches the in-flight promise; a rejection must evict itself or
// the failure would be served from cache until the TTL lapses.
export const getRoots = memoize(
  async (url: string, pat: string): Promise<Roots> => {
    try {
      return await fetchRoots(url, pat);
    } catch (err) {
      rootsCache.delete(url);
      throw err;
    }
  },
  { maxAge: 60_000, cache: rootsCache },
);

export const clearRootsCache = (): void => rootsCache.clear();
