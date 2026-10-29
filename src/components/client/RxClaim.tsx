"use client";

import { useEffect, useRef, useState } from "react";

import { solveCap } from "./cap";

export const RxClaim = ({ capApiEndpoint }: { capApiEndpoint?: string }) => {
  const [claim, setClaim] = useState<unknown>();
  const requested = useRef(false);

  useEffect(() => {
    // One claim per mount; a double-invoked effect must not consume two.
    if (requested.current) {
      return;
    }
    requested.current = true;
    void (async () => {
      try {
        const capToken = await solveCap(capApiEndpoint);
        const res = await fetch("/api/rx-claims", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(capToken ? { capToken } : {}),
        });
        setClaim(res.ok ? await res.json() : { error: await res.text() });
      } catch {
        setClaim({ error: "claim failed" });
      }
    })();
  }, [capApiEndpoint]);

  return (
    <section>
      {claim !== undefined && (
        <pre data-testid="rx-claim">{JSON.stringify(claim, null, 2)}</pre>
      )}
    </section>
  );
};
