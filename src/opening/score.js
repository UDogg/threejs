/* An original score, played by the browser itself: no recording is loaded.
   Plucked strings run in quavers over a low pad, wheels tick, and a drum marks
   each finished city. It follows the film's own clock, so it survives seeking. */
const BEAT = 60 / 96, QUAVER = BEAT / 2, BAR = BEAT * 4;
const CHORDS = [[38, 57, 62, 65], [34, 53, 58, 62], [41, 57, 60, 65], [36, 55, 60, 64]]; // Dm, Bb, F, C
const FIGURE = [1, 3, 2, 3, 1, 2, 3, 2];
const hertz = (note) => 440 * 2 ** ((note - 69) / 12);

export function createScore({ hits, busy, end }) {
  let audio = null, out, room, next = 0, on = false;

  function open() {
    audio = new AudioContext();
    out = audio.createGain();
    out.gain.value = 0;
    const squeeze = audio.createDynamicsCompressor();
    out.connect(squeeze).connect(audio.destination);
    const length = audio.sampleRate * 2.6, tail = audio.createBuffer(2, length, audio.sampleRate);
    for (let c = 0; c < 2; c++) { const d = tail.getChannelData(c); for (let i = 0; i < length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / length) ** 3.2; }
    room = audio.createConvolver();
    room.buffer = tail;
    const wet = audio.createGain();
    wet.gain.value = 0.32;
    room.connect(wet).connect(out);
  }
  function voice(type, freq, at, length, loud, { cut = 2400, attack = 0.005, to = 0 } = {}) {
    const osc = audio.createOscillator(), low = audio.createBiquadFilter(), gain = audio.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, at);
    if (to) osc.frequency.exponentialRampToValueAtTime(to, at + length * 0.6);
    low.frequency.setValueAtTime(cut, at);
    low.frequency.exponentialRampToValueAtTime(cut * 0.35, at + length);
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(loud, at + attack);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + length);
    osc.connect(low).connect(gain);
    gain.connect(out); gain.connect(room);
    osc.start(at); osc.stop(at + length + 0.05);
  }

  function play(quaver, at) {
    const time = quaver * QUAVER, bar = Math.floor(quaver / 8), chord = CHORDS[bar % 4], step = quaver % 8;
    if (time > end - 1.5) return;
    if (step === 0) {
      for (const spread of [-5, 6]) voice("sawtooth", hertz(chord[0]) * 2 ** (spread / 1200), at, BAR * 1.1, 0.09, { cut: 420, attack: 0.5 });
      voice("sawtooth", hertz(chord[1] - 12), at, BAR * 1.1, 0.04, { cut: 600, attack: 0.7 });
    }
    if (bar >= 1) voice("triangle", hertz(chord[FIGURE[step]] + (bar % 8 >= 4 && step % 4 === 1 ? 12 : 0)), at, 0.55, 0.13, { cut: 3200 });
    if (bar >= 4 && step % 4 === 0) voice("sawtooth", hertz([69, 70, 72, 67][bar % 4] + (step ? -2 : 0)), at, BEAT * 2.2, 0.035, { cut: 1500, attack: 0.18 });
    if (busy(time)) voice("square", 2600 - (step % 2) * 700, at, 0.03, 0.02, { cut: 5000 });
    for (const hit of hits) if (Math.round(hit / QUAVER) === quaver) voice("sine", 120, at, 1.3, 0.7, { to: 38 });
  }

  return {
    get on() { return on; },
    toggle() {
      if (!audio) open();
      on = !on;
      audio.resume();
      out.gain.setTargetAtTime(on ? 0.8 : 0, audio.currentTime, 0.15);
    },
    follow(time, playing) {
      if (!on || !playing) return;
      const ahead = Math.floor((time + 0.14) / QUAVER);
      if (ahead < next - 1 || ahead > next + 6) next = ahead; // the film was moved
      for (; next <= ahead; next++) play(next, audio.currentTime + Math.max(0, next * QUAVER - time));
    },
  };
}
