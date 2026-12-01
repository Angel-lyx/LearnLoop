/**
 * 白噪音：用 WebAudio 现场合成，不落地音频文件。
 *
 * 棕噪声经过低通/带通滤波，得到三种近似音色；音色差异靠滤波频率和增益控制，
 * 不需要版权素材，也不会让仓库变大。
 */

export type NoiseKind = "rain" | "cafe" | "library";

export const NOISE_LABELS: Record<NoiseKind, string> = {
  rain: "雨",
  cafe: "咖啡厅",
  library: "图书馆",
};

const PRESETS: Record<
  NoiseKind,
  { type: BiquadFilterType; freq: number; gain: number }
> = {
  rain: { type: "lowpass", freq: 900, gain: 0.06 },
  cafe: { type: "bandpass", freq: 500, gain: 0.05 },
  library: { type: "lowpass", freq: 300, gain: 0.04 },
};

export class NoisePlayer {
  private ctx: AudioContext | null = null;
  private source: AudioBufferSourceNode | null = null;

  start(kind: NoiseKind): void {
    this.stop();
    const Ctor =
      window.AudioContext ??
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!Ctor) return;

    const ctx = new Ctor();
    const buffer = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let index = 0; index < data.length; index += 1) {
      const white = Math.random() * 2 - 1;
      last = (last + 0.02 * white) / 1.02;
      data[index] = last * 3.2;
    }

    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = true;

    const filter = ctx.createBiquadFilter();
    filter.type = PRESETS[kind].type;
    filter.frequency.value = PRESETS[kind].freq;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0, ctx.currentTime);
    gain.gain.linearRampToValueAtTime(PRESETS[kind].gain, ctx.currentTime + 0.4);

    source.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    source.start();

    this.ctx = ctx;
    this.source = source;
  }

  stop(): void {
    try {
      this.source?.stop();
      void this.ctx?.close();
    } catch {
      // 已经关掉了
    }
    this.source = null;
    this.ctx = null;
  }

  get playing(): boolean {
    return this.source !== null;
  }
}
