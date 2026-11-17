import { Valkey } from "iovalkey";

import { config } from "./config";
import { Logger } from "./log";

/** Fleet identity map plus per-node TTL heartbeats hydrated from infra-kv. */
const PREFIX = "infra-kv";
const NAMESPACE = "stream-relay";
const FLEET_KEY = `${PREFIX}:${NAMESPACE}:fleet`;
const channel = `${PREFIX}:${NAMESPACE}:changes`;
const RECONCILE_INTERVAL_MS = 5_000;
const nodeKey = (id: string) => `${PREFIX}:${NAMESPACE}:connections:${id}`;

export type FleetNode = {
  id: string;
  host: string;
  connections: number;
  audience: number;
  limit: number;
};

type FleetSpec = { nodes: Record<string, string> };
type Heartbeat = Pick<FleetNode, "connections" | "audience" | "limit">;

const parseSpec = (raw: string | null): FleetSpec | undefined => {
  if (!raw) {
    return undefined;
  }
  try {
    const value = JSON.parse(raw) as { nodes?: unknown };
    const nodes =
      typeof value.nodes === "string" ? JSON.parse(value.nodes) : value.nodes;
    if (typeof nodes !== "object" || nodes === null || Array.isArray(nodes)) {
      return undefined;
    }
    if (Object.values(nodes).some((host) => typeof host !== "string")) {
      return undefined;
    }
    return { nodes: nodes as Record<string, string> };
  } catch {
    return undefined;
  }
};

const validCount = (value: unknown): value is number =>
  typeof value === "number" && Number.isSafeInteger(value) && value >= 0;

const parseHeartbeat = (raw: string): Heartbeat | undefined => {
  try {
    const value = JSON.parse(raw) as {
      connections?: unknown;
      audience?: unknown;
      limit?: unknown;
    };
    if (
      !validCount(value.connections) ||
      !validCount(value.audience) ||
      value.audience > value.connections ||
      !validCount(value.limit) ||
      value.limit === 0
    ) {
      return undefined;
    }
    return {
      connections: value.connections,
      audience: value.audience,
      limit: value.limit,
    };
  } catch {
    return undefined;
  }
};

type FleetClient = {
  get: () => FleetNode[];
  hydrate: () => Promise<void>;
  ready: () => Promise<void>;
  onChange: (listener: () => void) => () => void;
  close: () => void;
};

const createFleetClient = (): FleetClient => {
  // Without infra-kv there is no hydration or relay admission; the client stays empty.
  if (config.INFRA_KV_DSN === "") {
    return {
      get: () => [],
      hydrate: async () => undefined,
      ready: async () => undefined,
      onChange: () => () => undefined,
      close: () => undefined,
    };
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
  let hydrateAgain = false;
  let started = false;
  let reconcileTimer: ReturnType<typeof setInterval> | undefined;
  const changeListeners = new Set<() => void>();
  let firstHydrate!: () => void;
  const ready = new Promise<void>((resolve) => {
    firstHydrate = resolve;
  });

  const hydrate = async (): Promise<void> => {
    if (hydrating) {
      hydrateAgain = true;
      return;
    }
    hydrating = true;
    try {
      do {
        hydrateAgain = false;
        try {
          const spec = parseSpec(await reader.get(FLEET_KEY));
          if (!spec) {
            nodes = [];
          } else {
            const ids = Object.keys(spec.nodes);
            const counts =
              ids.length === 0 ? [] : await reader.mget(...ids.map(nodeKey));
            nodes = ids.flatMap((id, index) => {
              const raw = counts[index];
              // A missing TTL heartbeat means the relay is down and ineligible.
              if (raw === null || raw === undefined) {
                return [];
              }
              const heartbeat = parseHeartbeat(raw);
              return heartbeat
                ? [{ id, host: spec.nodes[id], ...heartbeat }]
                : [];
            });
          }
        } catch {
          nodes = [];
        }
        for (const listener of changeListeners) {
          listener();
        }
      } while (hydrateAgain);
    } finally {
      hydrating = false;
    }
  };

  const reconcile = () => (started ? hydrate() : undefined);

  void (async () => {
    reader.on("ready", reconcile);
    subscriber.on("ready", reconcile);
    subscriber.on("message", (received, _payload) => {
      if (received === channel) {
        void hydrate();
      }
    });
    await reader.connect().catch(() => undefined);
    await subscriber.connect().catch(() => undefined);
    await subscriber.subscribe(channel).catch(() => undefined);
    started = true;
    await hydrate();
    firstHydrate();
    reconcileTimer = setInterval(() => hydrate(), RECONCILE_INTERVAL_MS);
    reconcileTimer.unref();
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
      started = false;
      if (reconcileTimer) {
        clearInterval(reconcileTimer);
      }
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

/** Resolves after the first hydration attempt, including an empty or failed one. */
export const streamFleetReady = (): Promise<void> => fleet().ready();

/** Forces a coalesced re-read of the fleet map from infra-kv. */
export const hydrateStreamFleet = (): Promise<void> => fleet().hydrate();

export const onStreamFleetChange = (listener: () => void): (() => void) =>
  fleet().onChange(listener);

/** Nodes with valid heartbeats, including full relays and their audience counts. */
export const liveStreamNodes = (): FleetNode[] => [...fleet().get()];

const loadRatio = (node: FleetNode) => node.connections / node.limit;

/** Heartbeated nodes with connection headroom, least relative load first. */
export const healthyStreamNodes = (): FleetNode[] =>
  liveStreamNodes()
    .filter((node) => node.connections < node.limit)
    .sort((a, b) => loadRatio(a) - loadRatio(b));

// Admission responses are restricted to this stage relay hostname pattern.
const allowedHostname = /^s\d+\.stream\.stage\.2pm\.io$/;

const toOrigin = (host: string): string | undefined => {
  const hostname = host.startsWith("https://") ? host.slice(8) : host;
  return allowedHostname.test(hostname) ? `https://${hostname}` : undefined;
};

/** Least-loaded healthy node as an allowlisted origin, or undefined. */
export const selectStreamHost = (): string | undefined => {
  for (const node of healthyStreamNodes()) {
    const origin = toOrigin(node.host);
    if (origin) {
      return origin;
    }
  }
  return undefined;
};
