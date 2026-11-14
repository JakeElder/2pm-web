import { MPEGDecoderWebWorker } from "mpg123-decoder";

import { PCMRingBuffer } from "./pcm-ring-buffer";
import {
  ANALYSER_FFT_SIZE,
  ANALYSER_HOP_SIZE,
  SpectrumAnalyser,
  spectrumLevels,
} from "./spectrum-analyser";

/** Decoded PCM retained for visual catch-up, in seconds. */
const BUFFER_SECONDS = 45;
/** Upper bound on emitted level frames per second. */
const FRAME_INTERVAL_MS = 1000 / 30;
/** Delay before reopening the passive MP3 fetch after a failure. */
const FETCH_RETRY_MS = 30_000;
/** Audible playback is user-initiated, so fail after three quick attempts. */
const PLAY_ATTEMPTS = 3;
const PLAY_RETRY_MS = 1000;
/** Interval between element health checks. */
const STALL_CHECK_MS = 2000;
/** Frozen element position tolerated before the element is recreated. */
const STALL_RECREATE_MS = 4000;
/** Wall-clock budget for a play() promise to settle; some mobile browsers
 *  leave it pending forever on live streams. */
const PLAY_TIMEOUT_MS = 8000;
/** Probe value for detecting platform software-volume support. */
const VOLUME_PROBE = 0.5;

/** iOS accepts element volume writes and reports them back while changing
 *  no output; volume UI there is hardware buttons only. */
const isAppleMobile = () =>
  /iP(hone|ad|od)/.test(navigator.userAgent) ||
  (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);

export type StreamConnectionState = "connecting" | "live" | "retrying";

export interface StreamSessionState {
  connectionState: StreamConnectionState;
  playing: boolean;
  /** True between a play gesture and playback actually starting. */
  starting: boolean;
  volume: number;
  /** "software": element volume works; "hardware": the platform ignores
   *  element volume (iOS live streams) and only device buttons change it. */
  volumeMode: "software" | "hardware";
}

export interface StreamSession {
  /** Subscribes to level frames (0..1 per column, at most 30 per second). */
  onLevels(listener: (levels: number[]) => void): () => void;
  /** Subscribes to connection, playing, volume, and volume-mode changes. */
  onState(listener: (state: StreamSessionState) => void): () => void;
  /** Starts native audio playback; must be called from a user gesture. */
  play(): Promise<void>;
  /** Stops audio; the decode-only level feed keeps running. */
  pause(): void;
  /** Sets playback volume from 0 to 1 where the platform supports it. */
  setVolume(volume: number): void;
  /** Ends the session and releases every resource it holds. */
  close(): void;
}

export interface ConnectStreamOptions {
  /** Chunked audio/mpeg stream URL. */
  streamUrl: string;
  /** Level columns emitted to subscribers. */
  columns?: number;
}

let sharedSession: StreamSession | undefined;
let sharedStreamUrl: string | undefined;

/** Returns the page-wide stream session, creating it on first use. */
export const sharedStreamSession = (streamUrl: string): StreamSession => {
  if (!sharedSession || sharedStreamUrl !== streamUrl) {
    sharedSession?.close();
    sharedSession = connectStream({ streamUrl });
    sharedStreamUrl = streamUrl;
  }
  return sharedSession;
};

/** Averages decoded channel data into one mono buffer. */
export const downmixToMono = (channelData: Float32Array[]): Float32Array => {
  if (channelData.length === 0) {
    return new Float32Array(0);
  }
  const count = Math.min(...channelData.map((channel) => channel.length));
  const mono = new Float32Array(count);
  for (let index = 0; index < count; index++) {
    let sample = 0;
    for (const channel of channelData) {
      sample += channel[index] ?? 0;
    }
    mono[index] = sample / channelData.length;
  }
  return mono;
};

/** Converts a wall-clock distance in milliseconds to decoded samples. */
export const clockTargetSamples = (
  elapsedMs: number,
  sampleRate: number,
): number => (elapsedMs / 1000) * sampleRate;

/** Converts 0..1 levels to lit dot rows per column. */
export const levelsToLit = (
  levels: ArrayLike<number>,
  rows: number,
): number[] => Array.from(levels, (level) => Math.round(level * rows));

const delay = (milliseconds: number) =>
  new Promise<void>((resolve) => setTimeout(resolve, milliseconds));

/** Rejects when a promise does not settle within the timeout. */
const withTimeout = <T>(promise: Promise<T>, ms: number): Promise<T> =>
  new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("timed out")), ms);
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (error) => {
        clearTimeout(timer);
        reject(error);
      },
    );
  });

let zeroSpectrumCache: number[] | undefined;

/** All-zero spectrum used to decay levels without fresh analysis. */
const zeroSpectrum = () =>
  (zeroSpectrumCache ??= Array<number>(ANALYSER_FFT_SIZE / 2).fill(0));

/** Opens one live stream session: a decode-only MP3 fetch that always
 *  feeds the level pipeline, plus an opt-in native audio element for
 *  audible playback. Playback never routes through Web Audio: iOS Safari
 *  silences MediaElementSource graphs for streaming sources, so the
 *  element stays unrouted and volume is element volume where it works. */
export const connectStream = ({
  streamUrl,
  columns = 24,
}: ConnectStreamOptions): StreamSession => {
  const spectrum = new SpectrumAnalyser();
  const levelListeners = new Set<(levels: number[]) => void>();
  const stateListeners = new Set<(state: StreamSessionState) => void>();
  const state: StreamSessionState = {
    connectionState: "connecting",
    playing: false,
    starting: false,
    volume: 0,
    volumeMode: isAppleMobile() ? "hardware" : "software",
  };
  const current = Array<number>(columns).fill(0);
  const emitted = Array<number>(columns).fill(-1);
  const pcmWindow = new Float32Array(ANALYSER_FFT_SIZE);

  let filled = 0;
  let bins: Uint8Array | undefined;
  let animationFrame = 0;
  let lastPublishTime = 0;
  let disposed = false;

  let decoder: MPEGDecoderWebWorker | undefined;
  let ring: PCMRingBuffer | undefined;
  let fetchController: AbortController | undefined;
  let sampleRate = 0;
  let visualSample = 0;
  let clockAnchorTime = 0;

  let element: HTMLAudioElement | undefined;
  let intentionalTeardown = false;
  let lastElementTime = 0;
  let volumeProbed = state.volumeMode === "hardware";
  let watchdog: ReturnType<typeof setInterval> | undefined;
  let playAttempt: Promise<void> | undefined;
  let generation = 0;

  const emitState = () => {
    const snapshot = { ...state };
    for (const listener of stateListeners) {
      listener(snapshot);
    }
  };

  const setConnectionState = (connectionState: StreamConnectionState) => {
    if (state.connectionState === connectionState) {
      return;
    }
    state.connectionState = connectionState;
    emitState();
  };

  /** Feeds one PCM sample; each completed window becomes a spectrum. */
  const analyzeSample = (sample: number) => {
    pcmWindow[filled++] = sample;
    if (filled < ANALYSER_FFT_SIZE) {
      return;
    }
    bins = spectrum.analyze(pcmWindow);
    pcmWindow.copyWithin(0, ANALYSER_HOP_SIZE);
    filled = ANALYSER_FFT_SIZE - ANALYSER_HOP_SIZE;
  };

  /** Advances the analysis window to the wall-clock position, skipping
   *  ahead whenever decoding ran far past the visual position. */
  const advanceTo = (target: number) => {
    const buffer = ring;
    if (!buffer) {
      return;
    }
    const available = Math.min(Math.floor(target), buffer.writeIndex);
    if (available - visualSample > ANALYSER_FFT_SIZE) {
      visualSample = available - ANALYSER_FFT_SIZE;
      filled = 0;
    }
    while (visualSample < available && !disposed) {
      analyzeSample(buffer.at(visualSample));
      visualSample++;
    }
  };

  const shouldRender = () =>
    (ring !== undefined && visualSample < ring.writeIndex) ||
    current.some((value) => value > 0);

  const scheduleRender = () => {
    if (!disposed && animationFrame === 0 && shouldRender()) {
      animationFrame = requestAnimationFrame(render);
    }
  };

  const emitLevelsIfChanged = () => {
    let changed = false;
    for (let column = 0; column < columns; column++) {
      if (current[column] !== emitted[column]) {
        changed = true;
        break;
      }
    }
    if (!changed) {
      return;
    }
    for (let column = 0; column < columns; column++) {
      emitted[column] = current[column];
    }
    const frame = current.slice();
    for (const listener of levelListeners) {
      listener(frame);
    }
  };

  const render = (timestamp: number) => {
    animationFrame = 0;
    if (disposed) {
      return;
    }
    if (sampleRate > 0 && clockAnchorTime > 0) {
      advanceTo(clockTargetSamples(timestamp - clockAnchorTime, sampleRate));
    }
    const levels = spectrumLevels(bins ?? zeroSpectrum(), current, columns);
    for (let column = 0; column < columns; column++) {
      current[column] = levels[column];
    }
    const sincePublish = timestamp - lastPublishTime;
    if (sincePublish >= FRAME_INTERVAL_MS) {
      lastPublishTime = timestamp - (sincePublish % FRAME_INTERVAL_MS);
      emitLevelsIfChanged();
    }
    scheduleRender();
  };

  /** Writes one decoded MPEG chunk into the ring buffer as mono PCM. */
  const consume = (
    decoded: {
      channelData: Float32Array[];
      samplesDecoded: number;
      sampleRate: number;
    },
    worker: MPEGDecoderWebWorker,
  ) => {
    if (
      disposed ||
      decoder !== worker ||
      decoded.channelData.length === 0 ||
      decoded.samplesDecoded <= 0 ||
      decoded.sampleRate <= 0
    ) {
      return;
    }
    if (sampleRate > 0 && sampleRate !== decoded.sampleRate) {
      throw new Error("stream sample rate changed");
    }
    sampleRate = decoded.sampleRate;
    ring?.write(downmixToMono(decoded.channelData));
    scheduleRender();
  };

  /** Reconnects to the stream for the life of the session. */
  const runFetchLoop = async () => {
    const worker = decoder;
    const controller = fetchController;
    if (!worker || !controller) {
      return;
    }
    try {
      await worker.ready;
    } catch {
      return;
    }
    while (!disposed && decoder === worker) {
      try {
        const response = await fetch(streamUrl, { signal: controller.signal });
        if (!response.ok || !response.body) {
          throw new Error("stream unavailable");
        }
        setConnectionState("live");
        const reader = response.body.getReader();
        while (!disposed && decoder === worker) {
          const { done, value } = await reader.read();
          if (done) {
            break;
          }
          if (value) {
            consume(await worker.decode(value), worker);
          }
        }
      } catch {
        if (disposed || decoder !== worker) {
          return;
        }
        setConnectionState("retrying");
      }
      if (!disposed && decoder === worker) {
        await delay(FETCH_RETRY_MS);
      }
    }
  };

  /** Starts the decode-only feed that powers the levels. */
  const startIdle = () => {
    clockAnchorTime = performance.now();
    visualSample = 0;
    sampleRate = 0;
    filled = 0;
    bins = undefined;
    ring = new PCMRingBuffer(BUFFER_SECONDS * 48_000);
    decoder = new MPEGDecoderWebWorker({ enableGapless: false });
    fetchController = new AbortController();
    setConnectionState("connecting");
    void runFetchLoop();
  };

  const stopIdle = () => {
    fetchController?.abort();
    fetchController = undefined;
    const worker = decoder;
    if (worker) {
      void worker.ready.then(() => worker.free()).catch(() => {});
    }
    decoder = undefined;
    ring = undefined;
  };

  const createElement = () => {
    const el = new Audio();
    el.preload = "auto";
    const separator = streamUrl.includes("?") ? "&" : "?";
    el.src = `${streamUrl}${separator}relay-role=playback`;
    el.addEventListener("pause", onElementPause);
    return el;
  };

  /** Stops an element this session never committed to. */
  const discardElement = (el: HTMLAudioElement) => {
    el.removeEventListener("pause", onElementPause);
    el.pause();
    el.removeAttribute("src");
    el.load();
  };

  const teardownElement = () => {
    const el = element;
    element = undefined;
    if (el) {
      discardElement(el);
    }
    lastElementTime = 0;
  };

  const stopWatchdogs = () => {
    clearInterval(watchdog);
    watchdog = undefined;
  };

  /** Recreates a stalled element, keeping the audible stream alive. */
  const startWatchdogs = () => {
    stopWatchdogs();
    let frozenForMs = 0;
    watchdog = setInterval(() => {
      const el = element;
      if (disposed || !state.playing || !el) {
        return;
      }
      if (el.paused) {
        frozenForMs = 0;
        return;
      }
      frozenForMs =
        el.currentTime === lastElementTime ? frozenForMs + STALL_CHECK_MS : 0;
      lastElementTime = el.currentTime;
      if (frozenForMs >= STALL_RECREATE_MS) {
        void recreateElement();
      }
    }, STALL_CHECK_MS);
  };

  const recreateElement = async () => {
    if (disposed || !state.playing) {
      return;
    }
    const attempt = generation;
    stopWatchdogs();
    intentionalTeardown = true;
    teardownElement();
    intentionalTeardown = false;
    const el = createElement();
    el.volume = state.volume;
    try {
      await withTimeout(el.play(), PLAY_TIMEOUT_MS);
    } catch {
      discardElement(el);
      pause();
      return;
    }
    if (disposed || attempt !== generation || !state.playing) {
      discardElement(el);
      return;
    }
    element = el;
    startWatchdogs();
  };

  /** Returns to the paused state when playback ends without a user pause. */
  const onElementPause = (event: Event) => {
    const el = event.target as HTMLAudioElement;
    if (disposed || intentionalTeardown || !state.playing || el !== element) {
      return;
    }
    pause();
  };

  const pause = () => {
    if (!state.playing) {
      return;
    }
    generation++;
    state.playing = false;
    emitState();
    stopWatchdogs();
    intentionalTeardown = true;
    teardownElement();
    intentionalTeardown = false;
  };

  /** Detects once whether element volume writes stick; platforms that
   *  echo the write while ignoring it are classified up front instead. */
  const probeVolumeSupport = (el: HTMLAudioElement) => {
    el.volume = VOLUME_PROBE;
    state.volumeMode = el.volume === VOLUME_PROBE ? "software" : "hardware";
    el.volume = state.volume;
    volumeProbed = true;
    emitState();
  };

  const startPlayback = async () => {
    state.starting = true;
    emitState();
    try {
      for (let attempt = 1; attempt <= PLAY_ATTEMPTS; attempt++) {
        try {
          await beginElement();
          return;
        } catch (error) {
          if (disposed) {
            return;
          }
          if (attempt === PLAY_ATTEMPTS) {
            throw error;
          }
          await delay(PLAY_RETRY_MS);
        }
      }
    } finally {
      state.starting = false;
      emitState();
    }
  };

  const beginElement = async () => {
    const attempt = generation;
    const el = createElement();
    el.volume = state.volume;
    try {
      await withTimeout(el.play(), PLAY_TIMEOUT_MS);
    } catch (error) {
      discardElement(el);
      throw error;
    }
    if (disposed || attempt !== generation) {
      discardElement(el);
      return;
    }
    if (!volumeProbed) {
      probeVolumeSupport(el);
    }
    element = el;
    state.playing = true;
    emitState();
    startWatchdogs();
    scheduleRender();
  };

  const onVisibilityChange = () => scheduleRender();

  document.addEventListener("visibilitychange", onVisibilityChange);
  startIdle();
  scheduleRender();

  return {
    onLevels(listener: (levels: number[]) => void) {
      levelListeners.add(listener);
      return () => levelListeners.delete(listener);
    },
    onState(listener: (state: StreamSessionState) => void) {
      stateListeners.add(listener);
      listener({ ...state });
      return () => stateListeners.delete(listener);
    },
    play() {
      if (disposed || state.playing || state.starting) {
        return Promise.resolve();
      }
      playAttempt ??= startPlayback().finally(() => {
        playAttempt = undefined;
      });
      return playAttempt;
    },
    pause,
    setVolume(volume: number) {
      const clamped = Math.min(1, Math.max(0, volume));
      state.volume = clamped;
      if (element) {
        element.volume = clamped;
      }
      emitState();
    },
    close() {
      if (disposed) {
        return;
      }
      disposed = true;
      generation++;
      stopWatchdogs();
      stopIdle();
      intentionalTeardown = true;
      teardownElement();
      intentionalTeardown = false;
      cancelAnimationFrame(animationFrame);
      document.removeEventListener("visibilitychange", onVisibilityChange);
      levelListeners.clear();
      stateListeners.clear();
    },
  };
};
