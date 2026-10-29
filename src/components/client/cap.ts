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
