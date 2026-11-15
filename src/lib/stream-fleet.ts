import { Valkey } from "iovalkey";

import { config } from "./config";
import { Logger } from "./log";

/**
 * Server-side hydration of the stream relay fleet map from infra-kv:
 * the ansible-seeded `fleet` spec plus per-node live `connections:<id>`
 * keys (TTL'd by each relay; absent means down). Rehydrates on the
 * namespace changes channel; selection is advisory - relays enforce
 * their own admission.
 */

const PREFIX = "infra-kv";
const NAMESPACE = "stream-relay";
const FLEET_KEY = `${PREFIX}:${NAMESPACE}:fleet`;
const channel = `${PREFIX}:${NAMESPACE}:changes`;
const nodeKey = (id: string) => `${PREFIX}:${NAMESPACE}:connections:${id}`;

export type FleetNode = {
  id: string;
  host: string;
  connections: number;
  limit: number;
};

type FleetSpec = { nodes: Record<string, string> };

const parseSpec = (raw: string | null): FleetSpec | undefined => {
  if (!raw) {
    return undefined;
  }
  try {
    const value = JSON.parse(raw) as { nodes?: unknown };
    const nodes =
      typeof value.nodes === "string"
        ? (JSON.parse(value.nodes) as Record<string, string>)
        : (value.nodes as Record<string, string>);
    if (typeof nodes !== "object" || nodes === null) {
      return undefined;
    }
    return { nodes };
  } catch {
    return undefined;
  }
};

/** Heartbeat values are {connections, limit}; bare integers are legacy. */
const parseHeartbeat = (
  raw: string,
): { connections: number; limit: number } | undefined => {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    parsed = undefined;
  }
  if (
    typeof parsed === "object" &&
    parsed !== null &&
    typeof (parsed as { connections?: unknown }).connections === "number"
  ) {
    const value = parsed as { connections: number; limit?: unknown };
    return {
      connections: value.connections,
      limit: typeof value.limit === "number" ? value.limit : 0,
    };
  }
  const legacy = Number(raw);
  if (Number.isFinite(legacy) && raw.trim() !== "") {
    return { connections: legacy, limit: 0 };
  }
  return undefined;
};

type FleetClient = {
  get: () => FleetNode[];
  hydrate: () => Promise<void>;
  ready: () => Promise<void>;
  onChange: (listener: () => void) => () => void;
  close: () => void;
};

const createFleetClient = (): FleetClient => {
  // Dev without infra-kv: no hydration, selection always falls through to
  // the STREAM_URL seed and the slot endpoint reports no capacity.
  if (config.INFRA_KV_DSN === "") {
    const empty: FleetClient = {
      get: () => [],
      hydrate: async () => undefined,
      ready: async () => undefined,
      onChange: () => () => undefined,
      close: () => undefined,
    };
    return empty;
  }
  const reader = new Valkey(config.INFRA_KV_DSN, {
    lazyConnect: true,
    connectTimeout: 1_000,
    commandTimeout: 2_000,
    maxRetriesPerRequest: 1,
  }).on("error", (err: Error) => {
    Logger.event("valkey.client.failed", {
      err: `stream-fleet: ${String(err)}`,
    });
  });
  const subscriber = reader.duplicate();
  let nodes: FleetNode[] = [];
  let hydrating = false;
  const changeListeners = new Set<() => void>();
  let firstHydrate!: () => void;
  const ready = new Promise<void>((resolve) => {
    firstHydrate = resolve;
  });

  const hydrate = async (): Promise<void> => {
    if (hydrating) {
      return;
    }
    hydrating = true;
    try {
      const spec = parseSpec(await reader.get(FLEET_KEY));
      if (!spec) {
        nodes = [];
        return;
      }
      const ids = Object.keys(spec.nodes);
      const counts = await reader.mget(...ids.map(nodeKey));
      nodes = ids.flatMap((id, index) => {
        const raw = counts[index];
        // Absent key: the relay stopped heartbeating; never select it.
        if (raw === null) {
          return [];
        }
        const heartbeat = parseHeartbeat(raw);
        return heartbeat
          ? [
              {
                id,
                host: spec.nodes[id],
                connections: heartbeat.connections,
                limit: heartbeat.limit,
              },
            ]
          : [];
      });
      for (const listener of changeListeners) {
        listener();
      }
    } catch {
      nodes = [];
    } finally {
      hydrating = false;
    }
  };

  void (async () => {
    await reader.connect().catch(() => undefined);
    await subscriber.connect().catch(() => undefined);
    await hydrate();
    firstHydrate();
    subscriber.on("message", (received, _payload) => {
      if (received === channel) {
        void hydrate();
      }
    });
    await subscriber.subscribe(channel).catch(() => undefined);
  })();

  return {
    get: () => nodes,
    hydrate,
    ready: () => ready,
    onChange: (listener: () => void) => {
      changeListeners.add(listener);
      return () => changeListeners.delete(listener);
    },
    close: () => {
      void reader.quit().catch(() => undefined);
      void subscriber.quit().catch(() => undefined);
    },
  };
};

const globalForFleet = globalThis as typeof globalThis & {
  __2pmWebStreamFleet?: FleetClient;
};

const fleet = (): FleetClient =>
  (globalForFleet.__2pmWebStreamFleet ??= createFleetClient());

/** Resolves after the first hydration attempt (cold-start guard). */
export const streamFleetReady = (): Promise<void> => fleet().ready();

/** Forces a re-read of the fleet map from infra-kv. */
export const hydrateStreamFleet = (): Promise<void> => fleet().hydrate();

/** Subscribes to fleet map changes (per hydration). */
export const onStreamFleetChange = (listener: () => void): (() => void) =>
  fleet().onChange(listener);

const loadRatio = (node: FleetNode) =>
  node.limit > 0 ? node.connections / node.limit : node.connections;

/** Heartbeated nodes with headroom, least relative load first. */
export const healthyStreamNodes = (): FleetNode[] =>
  [...fleet().get()]
    .filter((node) => node.limit <= 0 || node.connections < node.limit)
    .sort((a, b) => loadRatio(a) - loadRatio(b));

/** The fleet spec carries bare hostnames; consumers get an origin. */
const toOrigin = (host: string) =>
  host.startsWith("http") ? host : `https://${host}`;

/** Least-loaded healthy node as an origin URL, or undefined when empty. */
export const selectStreamHost = (): string | undefined => {
  const node = healthyStreamNodes()[0];
  return node ? toOrigin(node.host) : undefined;
};
