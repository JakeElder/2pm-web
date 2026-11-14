export const solveCap = async (
  apiEndpoint?: string,
): Promise<string | undefined> => {
  if (!apiEndpoint) {
    return undefined;
  }
  const capOrigin = new URL(apiEndpoint).origin;
  window.CAP_CUSTOM_WASM_URL = `${capOrigin}/assets/cap_wasm_bg.wasm`;
  window.CAP_CUSTOM_HASHWX_URL = `${capOrigin}/assets/hashwx.wasm`;
  // Cap preloads WASM at module evaluation, so these URLs must be set first.
  const { default: Cap } = await import("cap-widget");
  const cap = new Cap({ apiEndpoint });
  const { token } = await cap.solve();
  return token;
};

const pending = new Map<string, Promise<string | undefined>>();

const startSolve = (apiEndpoint: string) =>
  solveCap(apiEndpoint).catch(() => undefined);

/** Start one background solve per endpoint; repeat mounts do not duplicate it. */
export const primeCap = (apiEndpoint?: string) => {
  if (apiEndpoint && !pending.has(apiEndpoint)) {
    pending.set(apiEndpoint, startSolve(apiEndpoint));
  }
};

/** Consume one single-use token and immediately prepare the next. */
export const consumeCapToken = async (apiEndpoint?: string) => {
  if (!apiEndpoint) {
    return undefined;
  }
  const token = pending.get(apiEndpoint) ?? startSolve(apiEndpoint);
  pending.set(apiEndpoint, startSolve(apiEndpoint));
  return token;
};
