import { Value } from "@sinclair/typebox/value";
import memoize, { type CacheItem } from "memoize";

import { AppError, ErrorCode } from "./errors";
import { Roots } from "./merkle";
import { OUTBOUND_REQUEST_TIMEOUT_MS } from "./outbound";

/** Pinned merkle roots from sctk-verify, cached for 60s. */
export class RootsCache {
  private static cache = new Map<string, CacheItem<Promise<Roots>>>();

  /**
   * Fetches and decodes the pinned root set.
   *
   * @param pat - GitHub PAT authorizing the raw fetch
   * @throws on a non-200 status or a body failing the Roots schema
   */
  static async fetch(url: string, pat: string): Promise<Roots> {
    try {
      const res = await fetch(url, {
        headers: {
          authorization: `Bearer ${pat}`,
          accept: "application/vnd.github.raw+json",
          "x-github-api-version": "2022-11-28",
        },
        signal: AbortSignal.timeout(OUTBOUND_REQUEST_TIMEOUT_MS),
      });
      if (!res.ok) {
        throw new AppError(ErrorCode.ROOTS_FETCH_FAILED, {
          url,
          status: res.status,
        });
      }
      return Value.Decode(Roots, await res.json());
    } catch (err) {
      if (err instanceof AppError) {
        throw err;
      }
      throw new AppError(ErrorCode.ROOTS_FETCH_FAILED, {
        url,
        cause: String(err),
      });
    }
  }

  /**
   * Returns the pinned roots, served from cache within the TTL.
   *
   * memoize caches the in-flight promise; a rejection must evict itself or
   * the failure would be served from cache until the TTL lapses.
   */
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

  /** Drops every cached root set; the next get refetches. */
  static clear(): void {
    RootsCache.cache.clear();
  }
}
