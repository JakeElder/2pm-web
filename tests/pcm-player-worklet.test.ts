import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";

import { describe, expect, test } from "bun:test";

type WorkletMessage =
  | { type: "samples"; samples: ArrayBuffer }
  | { type: "clear" }
  | { type: "start"; at: number };

type WorkletProcessor = {
  port: {
    onmessage: ((event: { data: WorkletMessage }) => void) | null;
  };
  process: (inputs: unknown[], outputs: Float32Array[][]) => boolean;
};

const loadProcessor = () => {
  let ProcessorConstructor: (new () => WorkletProcessor) | undefined;
  const sandbox = {
    AudioWorkletProcessor: class {
      port: WorkletProcessor["port"] = { onmessage: null };
    },
    currentTime: 0,
    registerProcessor: (
      _name: string,
      constructor: new () => WorkletProcessor,
    ) => {
      ProcessorConstructor = constructor;
    },
  };
  const source = readFileSync(
    new URL("../src/lib/pcm-player-worklet.js", import.meta.url),
    "utf8",
  );
  runInNewContext(source, sandbox);
  if (!ProcessorConstructor) {
    throw new Error("worklet processor was not registered");
  }
  const processor: WorkletProcessor = new ProcessorConstructor();
  return {
    processor,
    receive: (data: WorkletMessage) => processor.port.onmessage?.({ data }),
    setCurrentTime: (time: number) => {
      sandbox.currentTime = time;
    },
  };
};

describe("PCMPlayerProcessor", () => {
  test("waits for start and drains samples across chunk boundaries", () => {
    const { processor, receive, setCurrentTime } = loadProcessor();
    receive({ type: "samples", samples: new Float32Array([1, 2, 3]).buffer });
    receive({ type: "start", at: 2 });

    const left = new Float32Array(4);
    const right = new Float32Array(4);
    expect(processor.process([], [[left, right]])).toBe(true);
    expect([...left]).toEqual([0, 0, 0, 0]);

    setCurrentTime(2);
    receive({ type: "samples", samples: new Float32Array([4, 5]).buffer });
    processor.process([], [[left, right]]);
    expect([...left]).toEqual([1, 2, 3, 4]);
    expect([...right]).toEqual([1, 2, 3, 4]);

    const remaining = new Float32Array(3);
    processor.process([], [[remaining]]);
    expect([...remaining]).toEqual([5, 0, 0]);
  });

  test("clear drops queued samples and cancels the start time", () => {
    const { processor, receive, setCurrentTime } = loadProcessor();
    receive({ type: "samples", samples: new Float32Array([1, 2]).buffer });
    receive({ type: "start", at: 1 });
    receive({ type: "clear" });
    setCurrentTime(2);

    const output = new Float32Array(2);
    processor.process([], [[output]]);
    expect([...output]).toEqual([0, 0]);

    receive({ type: "samples", samples: new Float32Array([3, 4]).buffer });
    processor.process([], [[output]]);
    expect([...output]).toEqual([0, 0]);
  });
});
