let context: AudioContext | undefined;

/** Two soft bell notes. Made here, so there is no sound file to ship. */
export function chime() {
  context ??= new AudioContext();
  context.resume();
  const start = context.currentTime + 0.02;
  for (const [delay, pitch] of [
    [0, 659.3],
    [0.16, 987.8],
  ]) {
    for (const [overtone, level] of [
      [1, 0.16],
      [2.76, 0.03],
    ]) {
      const tone = context.createOscillator();
      const volume = context.createGain();
      tone.frequency.value = pitch * overtone;
      volume.gain.setValueAtTime(0, start + delay);
      volume.gain.linearRampToValueAtTime(level, start + delay + 0.01);
      volume.gain.exponentialRampToValueAtTime(0.0001, start + delay + 1.1);
      tone.connect(volume).connect(context.destination);
      tone.start(start + delay);
      tone.stop(start + delay + 1.2);
    }
  }
}
