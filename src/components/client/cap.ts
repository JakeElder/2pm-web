export const solveCap = async (
  apiEndpoint?: string,
): Promise<string | undefined> => {
  if (!apiEndpoint) {
    return undefined;
  }
  const capOrigin = new URL(apiEndpoint).origin;
  window.CAP_CUSTOM_WASM_URL = `${capOrigin}/assets/cap_wasm_bg.wasm`;
  window.CAP_CUSTOM_HASHWX_URL = `${capOrigin}/assets/hashwx.wasm`;
  // Cap preloads WASM during module evaluation, so its URLs must be set first.
  const { default: Cap } = await import("cap-widget");
  const cap = new Cap({ apiEndpoint });
  const { token } = await cap.solve();
  return token;
};

/** Solves for one request without retaining a token that could expire or replay. */
export const consumeCapToken = async (apiEndpoint?: string) => {
  if (!apiEndpoint) {
    return undefined;
  }
  return solveCap(apiEndpoint).catch(() => undefined);
};
