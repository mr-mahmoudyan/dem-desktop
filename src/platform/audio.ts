// A short, soft two-note chime made with the Web Audio API: no audio files to bundle.

let context: AudioContext | null = null;

/** Call from a click handler (e.g. Start) so the browser allows sound later. */
export function unlockAudio(): void {
  try {
    context ??= new AudioContext();
    if (context.state === "suspended") void context.resume();
  } catch (error) {
    console.warn("Audio is not available", error);
  }
}

function tone(ctx: AudioContext, frequency: number, start: number, length: number) {
  const oscillator = ctx.createOscillator();
  const gain = ctx.createGain();
  oscillator.type = "sine";
  oscillator.frequency.value = frequency;
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.exponentialRampToValueAtTime(0.22, start + 0.03);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + length);
  oscillator.connect(gain).connect(ctx.destination);
  oscillator.start(start);
  oscillator.stop(start + length + 0.05);
}

export function playChime(): void {
  if (!context) return;
  try {
    const t = context.currentTime;
    tone(context, 784, t, 1.4); // G5
    tone(context, 659.25, t + 0.22, 1.6); // E5
  } catch (error) {
    console.warn("Could not play the chime", error);
  }
}