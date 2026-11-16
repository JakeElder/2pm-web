"use client";

import { useEffect, useState } from "react";

import { EmailCollectorLoadingMessage } from "./EmailCollectorFrame";

export const EmailCollectorPendingMessage = ({
  settled,
}: {
  settled: Promise<unknown>;
}) => {
  const [pending, setPending] = useState(true);

  useEffect(() => {
    let mounted = true;
    const finish = () => {
      if (mounted) {
        setPending(false);
      }
    };
    void settled.then(finish, finish);
    return () => {
      mounted = false;
    };
  }, [settled]);

  return pending ? <EmailCollectorLoadingMessage /> : null;
};
