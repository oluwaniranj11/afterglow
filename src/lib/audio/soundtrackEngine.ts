import { getTrackById, type StudioTrackId } from "@/lib/audio/musicCatalog";

export interface ActiveAudioSession {
  stream?: MediaStream;
  stop: () => void;
}

function scheduleRhodesChord(params: {
  ctx: AudioContext;
  dest: AudioNode;
  chord: number[];
  bassFreq: number;
  start: number;
  duration: number;
  hasGroove: boolean;
  bpm: number;
}) {
  const { ctx, dest, chord, bassFreq, start, duration, hasGroove, bpm } = params;

  // Warm electric piano / Rhodes chord voices
  chord.forEach((freq, idx) => {
    const osc = ctx.createOscillator();
    const overtone = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = "sine";
    osc.frequency.setValueAtTime(freq, start);

    overtone.type = "triangle";
    overtone.frequency.setValueAtTime(freq * 2, start);

    const overGain = ctx.createGain();
    overGain.gain.setValueAtTime(0.08, start);
    overGain.gain.exponentialRampToValueAtTime(0.005, start + Math.min(1.1, duration));

    // Gentle staggered arpeggio feel on chord entry
    const noteStart = start + idx * 0.055;
    gain.gain.setValueAtTime(0.0001, noteStart);
    gain.gain.linearRampToValueAtTime(0.095, noteStart + 0.08);
    gain.gain.exponentialRampToValueAtTime(0.032, noteStart + duration * 0.72);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration + 0.15);

    osc.connect(gain);
    overtone.connect(overGain);
    overGain.connect(gain);
    gain.connect(dest);

    osc.start(noteStart);
    overtone.start(noteStart);
    osc.stop(start + duration + 0.2);
    overtone.stop(start + duration + 0.2);
  });

  // Warm sub-bass anchor
  const bass = ctx.createOscillator();
  const bassGain = ctx.createGain();
  bass.type = "sine";
  bass.frequency.setValueAtTime(bassFreq, start);
  bassGain.gain.setValueAtTime(0.0001, start);
  bassGain.gain.linearRampToValueAtTime(0.16, start + 0.09);
  bassGain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
  bass.connect(bassGain);
  bassGain.connect(dest);
  bass.start(start);
  bass.stop(start + duration + 0.05);

  // Gentle Afro-soul rim / shaker pulse at track BPM
  if (hasGroove) {
    const beatSec = 60 / bpm;
    for (let t = 0; t < duration - 0.1; t += beatSec) {
      const hitAt = start + t;
      const beatIndex = Math.round(t / beatSec);

      // Soft warm kick thump on beats 1 and 3
      if (beatIndex % 2 === 0) {
        const kick = ctx.createOscillator();
        const kGain = ctx.createGain();
        kick.type = "sine";
        kick.frequency.setValueAtTime(92, hitAt);
        kick.frequency.exponentialRampToValueAtTime(42, hitAt + 0.11);
        kGain.gain.setValueAtTime(0.14, hitAt);
        kGain.gain.exponentialRampToValueAtTime(0.0001, hitAt + 0.14);
        kick.connect(kGain);
        kGain.connect(dest);
        kick.start(hitAt);
        kick.stop(hitAt + 0.15);
      } else {
        // Soft rim-tick on off-beats
        const rim = ctx.createOscillator();
        const rGain = ctx.createGain();
        rim.type = "triangle";
        rim.frequency.setValueAtTime(760, hitAt);
        rim.frequency.exponentialRampToValueAtTime(340, hitAt + 0.035);
        rGain.gain.setValueAtTime(0.032, hitAt);
        rGain.gain.exponentialRampToValueAtTime(0.0001, hitAt + 0.045);
        rim.connect(rGain);
        rGain.connect(dest);
        rim.start(hitAt);
        rim.stop(hitAt + 0.05);
      }
    }
  }
}

export function startStudioSoundtrack(params: {
  trackId: StudioTrackId;
  durationSec: number;
  captureStreamOnly?: boolean;
}): ActiveAudioSession | null {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;

    const track = getTrackById(params.trackId);
    const ctx = new AudioCtx();
    const master = ctx.createGain();
    master.gain.setValueAtTime(0.001, ctx.currentTime);
    master.gain.exponentialRampToValueAtTime(0.55, ctx.currentTime + 0.9);
    master.gain.setValueAtTime(
      0.55,
      Math.max(ctx.currentTime + 1.0, ctx.currentTime + params.durationSec - 1.2)
    );
    master.gain.exponentialRampToValueAtTime(
      0.001,
      ctx.currentTime + params.durationSec
    );

    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = track.filterHz;
    filter.connect(master);

    let destStream: MediaStream | undefined;
    if (params.captureStreamOnly) {
      const dest = ctx.createMediaStreamDestination();
      master.connect(dest);
      destStream = dest.stream;
    } else {
      master.connect(ctx.destination);
    }

    const barSec = (60 / track.bpm) * 4;
    let cursor = ctx.currentTime;
    let barIdx = 0;
    const endAt = ctx.currentTime + params.durationSec;

    while (cursor < endAt) {
      const len = Math.min(barSec, endAt - cursor);
      const chord = track.chords[barIdx % track.chords.length];
      const bass = track.bassNotes[barIdx % track.bassNotes.length];
      scheduleRhodesChord({
        ctx,
        dest: filter,
        chord,
        bassFreq: bass,
        start: cursor,
        duration: len,
        hasGroove: track.hasGroove,
        bpm: track.bpm,
      });
      cursor += barSec;
      barIdx++;
    }

    return {
      stream: destStream,
      stop: () => {
        ctx.close().catch(() => {});
      },
    };
  } catch {
    return null;
  }
}

export async function startCustomAudioForStream(params: {
  audioUrl: string;
  durationSec: number;
}): Promise<ActiveAudioSession | null> {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;

    const audio = new Audio(params.audioUrl);
    audio.crossOrigin = "anonymous";
    audio.loop = true;

    const ctx = new AudioCtx();
    const source = ctx.createMediaElementSource(audio);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.01, ctx.currentTime);
    gain.gain.linearRampToValueAtTime(0.85, ctx.currentTime + 1.0);
    gain.gain.setValueAtTime(
      0.85,
      Math.max(ctx.currentTime + 1.1, ctx.currentTime + params.durationSec - 1.2)
    );
    gain.gain.linearRampToValueAtTime(0.01, ctx.currentTime + params.durationSec);

    const dest = ctx.createMediaStreamDestination();
    source.connect(gain);
    gain.connect(dest);

    await audio.play();

    return {
      stream: dest.stream,
      stop: () => {
        audio.pause();
        ctx.close().catch(() => {});
      },
    };
  } catch {
    return null;
  }
}
