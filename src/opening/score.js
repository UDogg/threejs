/* The score is a recording made by art/score.py, loaded only when it is wanted.
   While it plays, the film keeps time with it: a slow computer then skips
   pictures, and the music never stutters. */
export function createScore(src) {
  let sound = null, on = false, asked = false;
  const score = {
    refused() {}, // called when the browser will not play sound without a click
    get on() { return on; },
    set(next) {
      on = next;
      if (on && !sound) { sound = new Audio(src); sound.preload = "auto"; }
    },
    seek(time) { if (sound) sound.currentTime = time; },
    // Where the music is, or null while it is silent or still loading.
    get time() { return sound && !sound.paused && !sound.ended && !sound.seeking && sound.readyState > 2 ? sound.currentTime : null; },
    follow(time, playing, over) {
      if (!sound || asked) return;
      if (!on || (!playing && !over)) { if (!sound.paused) sound.pause(); return; }
      if (!sound.paused || !playing) return;
      sound.currentTime = time;
      asked = true;
      sound.play().catch((error) => { if (error.name === "NotAllowedError") { on = false; score.refused(); } }).finally(() => { asked = false; });
    },
  };
  return score;
}
