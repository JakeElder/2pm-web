import { Valkey } from "iovalkey";

import { config } from "./config";
import { Logger } from "./log";

/** Video fleet identity map plus per-node TTL heartbeats hydrated from infra-kv. */
const PREFIX = "infra-kv";
const NAMESPACE = "video-relay";
const FLEET_KEY = `${PREFIX}:${NAMESPACE}:fleet`;
const channel = `${PREFIX}:${NAMESPACE}:changes`;
const RECONCILE_INTERVAL_MS = 5_000;
const nodeKey = (id: string) => `${PREFIX}:${NAMESPACE}:connections:${id}`;

export type VideoFleetNode = {
  id: string;
  url: string;
  connections: number;
  outboundBps: number;
  limit: number;
  limitBps: number;
};

type FleetSpec = { nodes: Record<string, string> };
type Heartbeat = Omit<VideoFleetNode, "id">;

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

const validLimit = (value: unknown): value is number =>
  validCount(value) && value > 0;

const parseHeartbeat = (raw: string): Heartbeat | undefined => {
  try {
    const value = JSON.parse(raw) as {
      url?: unknown;
      connections?: unknown;
      outboundBps?: unknown;
      limit?: unknown;
      limitBps?: unknown;
    };
    if (
      typeof value.url !== "string" ||
      !validCount(value.connections) ||
      !validCount(value.outboundBps) ||
      !validLimit(value.limit) ||
      !validLimit(value.limitBps)
    ) {
      return undefined;
    }
    return {
      url: value.url,
      connections: value.connections,
      outboundBps: value.outboundBps,
      limit: value.limit,
      limitBps: value.limitBps,
    };
  } catch {
    return undefined;
  }
};

type FleetClient = {
  get: () => VideoFleetNode[];
  hydrate: () => Promise<void>;
  ready: () => Promise<void>;
  close: () => void;
};

const createFleetClient = (): FleetClient => {
  if (config.INFRA_KV_DSN === "") {
    return {
      get: () => [],
      hydrate: async () => undefined,
      ready: async () => undefined,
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
      err: `video-fleet: ${String(err)}`,
    });
  });
  const subscriber = reader.duplicate();
  let nodes: VideoFleetNode[] = [];
  let hydrating = false;
  let hydrateAgain = false;
  let started = false;
  let reconcileTimer: ReturnType<typeof setInterval> | undefined;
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
            const heartbeats =
              ids.length === 0 ? [] : await reader.mget(...ids.map(nodeKey));
            nodes = ids.flatMap((id, index) => {
              const raw = heartbeats[index];
              // A missing TTL heartbeat means the relay is down and ineligible.
              if (raw === null || raw === undefined) {
                return [];
              }
              const heartbeat = parseHeartbeat(raw);
              return heartbeat ? [{ id, ...heartbeat }] : [];
            });
          }
        } catch {
          nodes = [];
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
  __2pmWebVideoFleet?: FleetClient;
};

const fleet = (): FleetClient =>
  (globalForFleet.__2pmWebVideoFleet ??= createFleetClient());

/** Resolves after the first hydration attempt, including an empty or failed one. */
export const videoFleetReady = (): Promise<void> => fleet().ready();

/** Forces a coalesced re-read of the video fleet map from infra-kv. */
export const hydrateVideoFleet = (): Promise<void> => fleet().hydrate();

/** Nodes with valid heartbeats, including relays already at capacity. */
export const liveVideoNodes = (): VideoFleetNode[] => [...fleet().get()];

const loadRatio = (node: VideoFleetNode) =>
  Math.max(node.connections / node.limit, node.outboundBps / node.limitBps);

/** Nodes with session and bandwidth headroom, least relative load first. */
export const healthyVideoNodes = (): VideoFleetNode[] =>
  liveVideoNodes()
    .filter(
      (node) =>
        node.connections < node.limit && node.outboundBps < node.limitBps,
    )
    .sort((a, b) => loadRatio(a) - loadRatio(b));

// Eligible origins are bare HTTP URLs on port 8889 in the 100.64/10 network.
const bareIpv4Url = /^http:\/\/((?:\d{1,3}\.){3}\d{1,3}):8889\/?$/;

const toOrigin = (value: string): string | undefined => {
  const match = bareIpv4Url.exec(value);
  if (!match) {
    return undefined;
  }
  try {
    const url = new URL(value);
    const hostname = match[1];
    if (url.hostname !== hostname) {
      return undefined;
    }
    const octets = hostname.split(".").map(Number);
    if (
      octets.some((octet) => octet > 255) ||
      octets[0] !== 100 ||
      octets[1] < 64 ||
      octets[1] > 127
    ) {
      return undefined;
    }
    return url.origin;
  } catch {
    return undefined;
  }
};

/** Least-loaded healthy node as an allowlisted origin, or undefined. */
export const selectVideoHost = (): string | undefined => {
  for (const node of healthyVideoNodes()) {
    const origin = toOrigin(node.url);
    if (origin) {
      return origin;
    }
  }
  return undefined;
};
