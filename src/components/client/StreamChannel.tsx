"use client";

import type { ReactNode } from "react";
import { createContext, useContext, useEffect, useMemo, useState } from "react";

import { DotEq } from "./DotEq";

export type StreamChannel = "jungle" | "classical";

type StreamChannelValue = {
  baseUrl?: string;
  setBaseUrl: (url: string) => void;
  channel: StreamChannel;
  streamUrl?: string;
  selectChannel: (channel: StreamChannel) => void;
};

const StreamChannelContext = createContext<StreamChannelValue | undefined>(
  undefined,
);

export const channelStreamUrl = (baseUrl: string, channel: StreamChannel) =>
  `${baseUrl.endsWith("/") ? baseUrl : `${baseUrl}/`}${channel}`;

export const StreamChannelProvider = ({
  baseUrl,
  children,
}: {
  baseUrl?: string;
  children: ReactNode;
}) => {
  const [channel, selectChannel] = useState<StreamChannel>("jungle");
  const [base, setBaseUrl] = useState(baseUrl);
  useEffect(() => setBaseUrl(baseUrl), [baseUrl]);
  const value = useMemo(
    () => ({
      baseUrl: base,
      setBaseUrl,
      channel,
      streamUrl: base ? channelStreamUrl(base, channel) : undefined,
      selectChannel,
    }),
    [base, channel],
  );

  return (
    <StreamChannelContext.Provider value={value}>
      {children}
    </StreamChannelContext.Provider>
  );
};

export const useStreamChannel = () => {
  const value = useContext(StreamChannelContext);
  if (!value) {
    throw new Error("useStreamChannel requires StreamChannelProvider");
  }
  return value;
};

export const StreamDotEq = () => {
  const { streamUrl } = useStreamChannel();
  return <DotEq streamUrl={streamUrl} />;
};
