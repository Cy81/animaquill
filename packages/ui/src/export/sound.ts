import {
  MIX_CHANNELS,
  MIX_PIECE_SECONDS,
  MIX_SAMPLE_RATE,
  type MixedPiece,
} from "@animaquill/audio";
import type { EncodedFrame, SoundCodecName } from "@animaquill/media";
import { whileItMoves } from "@animaquill/render";

/** Enough for music, as streaming services have it for stereo. */
const SOUND_BITRATE = 192_000;
/** Pieces waiting in the encoder. Each is ten seconds, so one is plenty. */
const ENCODER_QUEUE = 2;

export interface SoundEncoding {
  readonly codec: SoundCodecName;
  readonly config: AudioEncoderConfig;
}

export type SoundSupportCheck = (config: AudioEncoderConfig) => Promise<boolean>;

export const browserSoundSupport: SoundSupportCheck = async (config) => {
  if (typeof AudioEncoder === "undefined") return false;
  try {
    return (await AudioEncoder.isConfigSupported(config)).supported === true;
  } catch {
    return false;
  }
};

const CODEC_STRINGS: Readonly<Record<SoundCodecName, string>> = {
  aac: "mp4a.40.2",
  opus: "opus",
};

/**
 * AAC where it can be, which is what every player takes. Browsers without it get Opus, which goes in
 * an MP4 just as well and keeps the H.264 of the picture: changing to WebM for the sound would also
 * take H.264 away, and that would cost more players than Opus does. WebM only takes Opus.
 */
export async function chooseSoundEncoding(
  container: "mp4" | "webm",
  supported: SoundSupportCheck = browserSoundSupport,
): Promise<SoundEncoding | undefined> {
  const codecs: readonly SoundCodecName[] = container === "mp4" ? ["aac", "opus"] : ["opus"];
  for (const codec of codecs) {
    const config: AudioEncoderConfig = {
      codec: CODEC_STRINGS[codec],
      sampleRate: MIX_SAMPLE_RATE,
      numberOfChannels: MIX_CHANNELS,
      bitrate: SOUND_BITRATE,
    };
    if (await supported(config)) return { codec, config };
  }
  return undefined;
}

/** What a mixer gives: a piece of the timeline as samples. */
export interface PieceMixer {
  mix(from: number, frames: number): Promise<MixedPiece>;
  /** Lets go of the files it reads. */
  close?(): void;
}

export type MakeAudioEncoder = (
  init: AudioEncoderInit,
) => Pick<AudioEncoder, "configure" | "encode" | "flush" | "close" | "encodeQueueSize">;

/**
 * The encoder itself failed, or stopped giving anything, and not the sound that goes into it. An
 * encoder can be in the process of the graphics card, and goes with it: another one may well work.
 */
export class SoundEncoderFailed extends Error {
  constructor(cause: unknown) {
    super(cause instanceof Error ? cause.message : String(cause), { cause });
    this.name = "SoundEncoderFailed";
  }
}

/**
 * The sound of an export: mixed piece by piece and encoded as it goes, so that the sound of an hour
 * is never in memory. It keeps up with the picture: `until` mixes as far as the frames have got, and
 * the file gets both in turns. Times of the file start at zero, like those of the picture.
 */
export class SoundTrackEncoder {
  readonly #mixer: PieceMixer;
  readonly #from: number;
  readonly #total: number;
  readonly #encoder: ReturnType<MakeAudioEncoder>;
  #done = 0;
  /** How many chunks came out. */
  #given = 0;
  #failed: SoundEncoderFailed | undefined;
  #isClosed = false;

  constructor(
    mixer: PieceMixer,
    range: { readonly from: number; readonly to: number },
    encoding: SoundEncoding,
    onChunk: (frame: EncodedFrame, decoderConfig?: AudioDecoderConfig) => void,
    make: MakeAudioEncoder = (init) => new AudioEncoder(init),
  ) {
    this.#mixer = mixer;
    this.#from = range.from;
    this.#total = Math.round((range.to - range.from) * MIX_SAMPLE_RATE);
    this.#encoder = make({
      output: (chunk, meta) => {
        if (this.#isClosed) return;
        this.#given += 1;
        const data = new Uint8Array(chunk.byteLength);
        chunk.copyTo(data);
        const frame: EncodedFrame = {
          data,
          key: true,
          timestamp: chunk.timestamp / 1e6,
          duration: (chunk.duration ?? 0) / 1e6,
        };
        onChunk(frame, meta?.decoderConfig);
      },
      error: (error) => {
        this.#failed ??= new SoundEncoderFailed(error);
      },
    });
    try {
      this.#encoder.configure(encoding.config);
    } catch (error) {
      throw new SoundEncoderFailed(error);
    }
  }

  /** Seconds of sound encoded so far. */
  get seconds(): number {
    return this.#done / MIX_SAMPLE_RATE;
  }

  /** Mixes and encodes until there is sound for this many seconds of the file, or all of it. */
  async until(seconds: number): Promise<void> {
    const wanted = Math.min(Math.ceil(seconds * MIX_SAMPLE_RATE), this.#total);
    while (this.#done < wanted) {
      if (this.#failed !== undefined) throw this.#failed;
      const frames = Math.min(MIX_PIECE_SECONDS * MIX_SAMPLE_RATE, this.#total - this.#done);
      const piece = await this.#mixer.mix(this.#from + this.#done / MIX_SAMPLE_RATE, frames);
      this.#encode(piece, this.#done);
      this.#done += frames;
      if (this.#encoder.encodeQueueSize > ENCODER_QUEUE) await this.#moving(this.#room());
    }
    if (this.#failed !== undefined) throw this.#failed;
  }

  async #room(): Promise<void> {
    while (this.#encoder.encodeQueueSize > ENCODER_QUEUE) {
      if (this.#failed !== undefined || this.#isClosed) return;
      await new Promise((resolve) => setTimeout(resolve, 10));
    }
  }

  /** Waits for the encoder. Whatever goes wrong meanwhile is about that, also when nothing moves. */
  async #moving(work: Promise<void>): Promise<void> {
    try {
      const queued = () => this.#encoder.encodeQueueSize;
      await whileItMoves(work, () => ({ given: this.#given, queued: queued() }));
    } catch (error) {
      throw this.#failed ?? new SoundEncoderFailed(error);
    }
    if (this.#failed !== undefined) throw this.#failed;
  }

  #encode(piece: MixedPiece, at: number): void {
    const frames = piece.length;
    const data = new Float32Array(frames * MIX_CHANNELS);
    for (let channel = 0; channel < MIX_CHANNELS; channel += 1) {
      const from = Math.min(channel, piece.numberOfChannels - 1);
      data.set(piece.getChannelData(from).subarray(0, frames), channel * frames);
    }
    const audio = new AudioData({
      format: "f32-planar",
      sampleRate: MIX_SAMPLE_RATE,
      numberOfFrames: frames,
      numberOfChannels: MIX_CHANNELS,
      timestamp: Math.round((at * 1e6) / MIX_SAMPLE_RATE),
      data,
    });
    try {
      this.#encoder.encode(audio);
    } catch (error) {
      throw this.#failed ?? new SoundEncoderFailed(error);
    } finally {
      audio.close();
    }
  }

  /** All of it, and everything out of the encoder. */
  async finish(): Promise<void> {
    await this.until(Infinity);
    this.#mixer.close?.();
    // One that is closed already, as after an error, rejects this or throws.
    await this.#moving((async () => this.#encoder.flush())());
    this.#encoder.close();
  }

  close(): void {
    this.#isClosed = true;
    this.#mixer.close?.();
    try {
      this.#encoder.close();
    } catch {
      // It was closed already.
    }
  }
}
