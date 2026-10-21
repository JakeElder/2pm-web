import memoize, { type CacheItem } from "memoize";
import { Type, type Static } from "@sinclair/typebox";
import { Value } from "@sinclair/typebox/value";
import { config } from "./config";

const Roots = Type.Array(Type.String({ pattern: "^[0-9a-f]{64}$" }));
const rootsCache = new Map<undefined, CacheItem<Promise<Roots>>>();

export type Roots = Static<typeof Roots>;

export const fetchRoots = async (): Promise<Roots> => {
  const res = await fetch(config.SCTK_VERIFY_ROOT_JSON_URL, {
    headers: {
      authorization: `Bearer ${config.SCTK_VERIFY_GITHUB_PAT}`,
      accept: "application/vnd.github.raw+json",
      "x-github-api-version": "2022-11-28",
    },
  });
  if (!res.ok) {
    throw new Error(`roots fetch: HTTP ${res.status}`);
  }
  return Value.Decode(Roots, await res.json());
};

export const getRoots = memoize(
  async (): Promise<Roots> => {
    try {
      return await fetchRoots();
    } catch (err) {
      rootsCache.clear();
      throw err;
    }
  },
  { maxAge: 60_000, cache: rootsCache },
);

export const clearRootsCache = (): void => rootsCache.clear();
