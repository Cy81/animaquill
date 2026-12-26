import type { SoundEncoding } from "./sound.ts";

/**
 * The signal sent through: silence, noise, then silence longer than the longest delay it can tell.
 * All in samples.
 */
const NOISE_AT = 4800;
const NOISE_LENGTH = 2048;
/** Longer than this is not something an encoder adds. The longest known is the AAC of a Mac: 2112. */
const MOST_DELAY = 6000;
const PROBE_LENGTH = NOISE_AT + NOISE_LENGTH + MOST_DELAY;
/** Measured over 0.8 where the noise is, and never up to 0.1 anywhere else. */
const CLEAR = 0.5;
/** A codec that hangs must not make the export hang. */
const PATIENCE_MS = 5000;

/** The same noise every time. Noise is like itself at one sample only; a sine is at every period. */
const NOISE = (() => {
  const noise = new Float32Array(NOISE_LENGTH);
  let seed = 1;
  for (let index = 0; index < NOISE_LENGTH; index += 1) {
    seed = (Math.imul(seed, 1103515245) + 12345) & 0x7fffffff;
    noise[index] = (seed / 0x40000000 - 1) * 0.5;
  }
  return noise;
})();

/**
 * How many samples later the decoded sound is than what went in; 0 when the signal is not to be
 * found. So is a sound that is early: it only looks for a later one.
 */
function delayIn(heard: Float32Array): number {
  let noiseEnergy = 0;
  for (const value of NOISE) noiseEnergy += value * value;
  let best = CLEAR;
  let delay = 0;
  for (let late = 0; late <= MOST_DELAY; late += 1) {
    const from = NOISE_AT + late;
    let match = 0;
    let energy = 0;
    for (let index = 0; index < NOISE_LENGTH; index += 1) {
      const value = heard[from + index] ?? 0;
      match += value * (NOISE[index] as number);
      energy += value * value;
    }
    const likeness = energy > 0 ? match / Math.sqrt(energy * noiseEnergy) : 0;
    if (likeness > best) {
      best = likeness;
      delay = late;
    }
  }
  return delay;
}

/** Encodes and decodes it, laid out by the times of the packets: those are what a file gets. */
async function throughCodec(
  config: AudioEncoderConfig,
  stopped: Promise<never>,
): Promise<Float32Array> {
  const { sampleRate, numberOfChannels } = config;
  const heard = new Float32Array(PROBE_LENGTH);
  const chunks: EncodedAudioChunk[] = [];
  let decoderConfig: AudioDecoderConfig | undefined;
  const failed = Promise.withResolvers<never>();
  // It may fail while nothing waits for it, which is not an error nobody handles.
  failed.promise.catch(() => {});
  const orStopped = <T>(work: Promise<T>) => Promise.race([work, failed.promise, stopped]);

  let encoder: AudioEncoder | undefined;
  let decoder: AudioDecoder | undefined;
  try {
    encoder = new AudioEncoder({
      output: (chunk, meta) => {
        decoderConfig ??= meta?.decoderConfig;
        chunks.push(chunk);
      },
      error: failed.reject,
    });
    encoder.configure(config);
    const data = new Float32Array(PROBE_LENGTH * numberOfChannels);
    for (let channel = 0; channel < numberOfChannels; channel += 1) {
      data.set(NOISE, channel * PROBE_LENGTH + NOISE_AT);
    }
    const audio = new AudioData({
      format: "f32-planar",
      sampleRate,
      numberOfFrames: PROBE_LENGTH,
      numberOfChannels,
      timestamp: 0,
      data,
    });
    try {
      encoder.encode(audio);
    } finally {
      audio.close();
    }
    await orStopped(encoder.flush());
    if (!decoderConfig) throw new Error("The encoder did not say how to decode its sound");

    decoder = new AudioDecoder({
      output: (piece) => {
        try {
          const samples = new Float32Array(piece.numberOfFrames);
          piece.copyTo(samples, { planeIndex: 0, format: "f32-planar" });
          const at = Math.round((piece.timestamp * sampleRate) / 1e6);
          const from = Math.max(-at, 0);
          const to = Math.min(samples.length, heard.length - at);
          if (from < to) heard.set(samples.subarray(from, to), at + from);
        } catch (error) {
          failed.reject(error);
        } finally {
          piece.close();
        }
      },
      error: failed.reject,
    });
    decoder.configure(decoderConfig);
    for (const chunk of chunks) decoder.decode(chunk);
    await orStopped(decoder.flush());
    return heard;
  } finally {
    // One that failed has closed itself; closing it again throws.
    if (encoder && encoder.state !== "closed") encoder.close();
    if (decoder && decoder.state !== "closed") decoder.close();
  }
}

/** The same settings give the same delay as long as the page is open: once is enough. */
const measured = new Map<string, number>();

/**
 * How many samples the encoder adds at the start: that is how late the sound is in a file written with
 * the times it gives. It differs from system to system and none of them says so, so it is measured.
 * What cannot be measured, fails or is stopped is 0, and the file is written as before: a sound that
 * is a little late is better than no export.
 *
 * Opus is not measured and always 0: it has what it adds in its own header (pre-skip), which players
 * cut by. With an edit list on top, Chrome cuts it twice.
 */
export async function soundDelay(
  { codec, config }: SoundEncoding,
  signal: AbortSignal,
): Promise<number> {
  if (codec === "opus" || signal.aborted) return 0;
  const key = JSON.stringify(config);
  const known = measured.get(key);
  if (known !== undefined) return known;

  const stopped = Promise.withResolvers<never>();
  stopped.promise.catch(() => {});
  const stop = () => stopped.reject(new Error("Measuring the delay of the sound was stopped"));
  const patience = setTimeout(stop, PATIENCE_MS);
  signal.addEventListener("abort", stop);
  try {
    const delay = delayIn(await throughCodec(config, stopped.promise));
    measured.set(key, delay);
    return delay;
  } catch (error) {
    if (!signal.aborted)
      console.warn("Could not measure how late the encoder has the sound", error);
    return 0;
  } finally {
    clearTimeout(patience);
    signal.removeEventListener("abort", stop);
  }
}
