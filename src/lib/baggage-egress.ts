import { config } from "./config";

const privateAddress = (host: string): boolean => {
  const match = host.match(/^(\d{1,3})\.(\d{1,3})\.\d{1,3}\.\d{1,3}$/);
  if (!match) {
    return false;
  }
  const [first, second] = [Number(match[1]), Number(match[2])];
  return (
    first === 127 ||
    first === 10 ||
    (first === 172 && second >= 16 && second <= 31) ||
    (first === 192 && second === 168) ||
    (first === 169 && second === 254)
  );
};

const configuredHosts = (): Set<string> => {
  const hosts = new Set<string>();
  for (const url of [config.MAIL_PRODUCER_URL, config.TELLER_URL]) {
    hosts.add(new URL(url).hostname.toLowerCase());
  }
  for (const host of config.OTEL_BAGGAGE_EGRESS_HOSTS.split(",")) {
    const trimmed = host.trim().toLowerCase();
    if (trimmed.length > 0) {
      hosts.add(trimmed);
    }
  }
  return hosts;
};

/** Allows baggage only to configured internal services, loopback/private networks,
 * and allowlisted hosts. Other hosts keep traceparent but never receive e2e baggage. */
export const baggageEgressAllowed = (url: URL): boolean => {
  const host = url.hostname.toLowerCase();
  return (
    host === "localhost" ||
    host.endsWith(".localhost") ||
    privateAddress(host) ||
    configuredHosts().has(host)
  );
};
