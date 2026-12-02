/**
 * What the share video needs from a browser, asked without loading the video's code (OGL and the
 * encoder load only when a video is made). This folder held the backs' live drawing too, until a
 * back became an engraved plate, a still picture (decisions.md #58, part 2).
 */
let videoOk: Promise<boolean> | null = null;
/** The 1080p video frame and H.264 Level 4.0/4.1 profiles (../loop/makeLoop uses the same). */
export const VIDEO = {
  width: 1920,
  height: 1080,
  fps: 30,
  bitrate: 8_000_000,
  codecs: ["avc1.420028", "avc1.4d0028", "avc1.640028", "avc1.420029", "avc1.640029"],
} as const;

/** Automatic 720p fallback for mobile/older hardware encoders that cap out at H.264 Level 3.1. */
export const VIDEO_FALLBACK = {
  width: 1280,
  height: 720,
  fps: 30,
  bitrate: 4_000_000,
  codecs: ["avc1.42001f", "avc1.4d0028", "avc1.640028"],
} as const;

export interface VideoSpec {
  codec: string;
  width: number;
  height: number;
  fps: number;
  bitrate: number;
}

let specPromise: Promise<VideoSpec | null> | null = null;

/** Pick the highest H.264 VideoEncoder spec supported by this browser (1080p first, 720p fallback). */
export function pickVideoSpec(): Promise<VideoSpec | null> {
  specPromise ??= (async () => {
    if (typeof window === "undefined" || typeof VideoEncoder === "undefined" || typeof VideoFrame === "undefined" || !canDrawLive()) return null;
    for (const tier of [VIDEO, VIDEO_FALLBACK]) {
      for (const codec of tier.codecs) {
        try {
          const r = await VideoEncoder.isConfigSupported({
            codec,
            width: tier.width,
            height: tier.height,
            bitrate: tier.bitrate,
            framerate: tier.fps,
          });
          if (r.supported) return { codec, width: tier.width, height: tier.height, fps: tier.fps, bitrate: tier.bitrate };
        } catch {
          // try the next profile
        }
      }
    }
    return null;
  })();
  return specPromise;
}

/**
 * Whether this browser can make the share loop: WebGL, WebCodecs, and an H.264 encoder that takes
 * 1080p or 720p. Asked once; it loads nothing (the loop's code loads only when asked to make one),
 * so offering the button costs no download.
 */
export function canMakeLoop(): Promise<boolean> {
  videoOk ??= pickVideoSpec().then(Boolean);
  return videoOk;
}

let supported: boolean | null = null;

export function canDrawLive(): boolean {
  if (supported !== null) return supported;
  if (typeof document === "undefined") return false;
  try {
    const gl = document.createElement("canvas").getContext("webgl");
    supported = !!gl;
    gl?.getExtension("WEBGL_lose_context")?.loseContext();
  } catch {
    supported = false;
  }
  return supported;
}
