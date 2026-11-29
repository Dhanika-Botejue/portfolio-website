// Makes the sidebar keyboard playable. The 8 white keys run from middle C
// to the C above it: Home C, Building D, More E, the blank key F, GitHub G,
// LinkedIn A, Resume B, Email high C. Links still work as links; the blank
// key and the black keys (the sharps) only make sound.
//
// The sound is a real grand piano: the Salamander Grand Piano recordings
// (by Alexander Holm, CC BY 3.0), stored in assets/audio/piano/.
// Only 5 recordings are needed; every other note plays the nearest one
// shifted by a semitone. If they can't load, a simple synth tone is used.
(function () {
  const sidebar = document.querySelector('.sidebar');
  if (!sidebar) return;

  // middle C (C4) up to C5, in Hz (used by the fallback synth)
  const NOTES = {
    C: 261.63, 'C#': 277.18, D: 293.66, 'D#': 311.13, E: 329.63,
    F: 349.23, 'F#': 369.99, G: 392.0, 'G#': 415.3, A: 440.0, 'A#': 466.16, B: 493.88,
    C5: 523.25
  };
  const WHITE = ['C', 'D', 'E', 'F', 'G', 'A', 'B', 'C5'];
  const HAS_SHARP = { C: true, D: true, F: true, G: true, A: true };

  const SAMPLE_URL = './assets/audio/piano/';
  // note -> [recording to use, semitones to shift it]
  const SAMPLE_FOR = {
    C: ['C4', 0], 'C#': ['C4', 1], D: ['Ds4', -1], 'D#': ['Ds4', 0], E: ['Ds4', 1],
    F: ['Fs4', -1], 'F#': ['Fs4', 0], G: ['Fs4', 1], 'G#': ['A4', -1], A: ['A4', 0],
    'A#': ['A4', 1], B: ['C5', -1], C5: ['C5', 0]
  };
  const buffers = {};
  let loading = false;
  let ctx = null;

  function getCtx() {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return null;
    if (!ctx) {
      // iPhones mute Web Audio when the silent switch is on; asking for
      // "playback" lets the keyboard be heard anyway (Safari 16.4+).
      try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch (e) {}
      ctx = new AudioCtx();
    }
    return ctx;
  }

  // Phones only allow audio to start from a finished tap (finger lifted),
  // not from touching down. So the first time, unlock on pointerup by
  // resuming the context and playing a silent blip.
  let unlocked = false;
  function unlock() {
    if (unlocked || !getCtx()) return;
    unlocked = true;
    ctx.resume();
    const blip = ctx.createBufferSource();
    blip.buffer = ctx.createBuffer(1, 1, 22050);
    blip.connect(ctx.destination);
    blip.start(0);
  }

  // Start downloading the recordings the first time someone comes near
  // the keyboard, so the page itself never waits on them.
  function loadSamples() {
    if (loading || !getCtx()) return;
    loading = true;
    ['C4', 'Ds4', 'Fs4', 'A4', 'C5'].forEach(function (name) {
      fetch(SAMPLE_URL + name + '.mp3')
        .then(function (res) { if (!res.ok) throw new Error(res.status); return res.arrayBuffer(); })
        .then(function (data) {
          return new Promise(function (resolve, reject) { ctx.decodeAudioData(data, resolve, reject); });
        })
        .then(function (buf) { buffers[name] = buf; })
        .catch(function () { /* that note falls back to the synth */ });
    });
  }

  function play(note) {
    if (!getCtx()) return;
    if (ctx.state !== 'running') ctx.resume();
    loadSamples();
    const pick = SAMPLE_FOR[note];
    const buf = pick && buffers[pick[0]];
    if (!buf) { synth(NOTES[note]); return; }

    const t = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.playbackRate.value = Math.pow(2, pick[1] / 12);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.7, t);
    gain.gain.setValueAtTime(0.7, t + 1.6);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 3.2); // let it ring, then fade
    src.connect(gain);
    gain.connect(ctx.destination);
    src.start(t);
    src.stop(t + 3.3);
  }

  // Fallback tone if the recordings haven't loaded (or can't): a few
  // harmonics with a quick attack and a fading tail.
  function synth(freq) {
    const t = ctx.currentTime;
    const out = ctx.createGain();
    out.gain.setValueAtTime(0.0001, t);
    out.gain.exponentialRampToValueAtTime(0.22, t + 0.006);
    out.gain.exponentialRampToValueAtTime(0.0001, t + 1.8);

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(freq * 8, t);
    filter.frequency.exponentialRampToValueAtTime(freq * 2, t + 1.2);

    out.connect(filter);
    filter.connect(ctx.destination);

    [[1, 1], [2, 0.45], [3, 0.2], [4, 0.1]].forEach(function (p) {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq * p[0];
      osc.detune.value = (Math.random() - 0.5) * 4; // a touch of warmth
      g.gain.value = p[1];
      osc.connect(g);
      g.connect(out);
      osc.start(t);
      osc.stop(t + 1.9);
    });
  }

  function pressVisual(el) {
    el.classList.add('is-down');
    setTimeout(function () { el.classList.remove('is-down'); }, 160);
  }

  const keys = sidebar.querySelectorAll('.nav a, .social-links > *');
  keys.forEach(function (key, i) {
    const note = WHITE[i];
    if (!note) return;
    key.dataset.note = note;

    if (HAS_SHARP[note]) {
      const black = document.createElement('span');
      black.className = 'black-key';
      black.dataset.note = note + '#';
      black.setAttribute('aria-hidden', 'true');
      key.appendChild(black);
    }
  });
  sidebar.classList.add('piano');

  // begin loading the piano recordings once someone heads for the keyboard
  ['pointerenter', 'touchstart', 'focusin'].forEach(function (type) {
    sidebar.addEventListener(type, loadSamples, { once: true, passive: true });
  });

  // A note pressed before audio was allowed waits for the finger to lift.
  let pending = null;

  function noteFor(target) {
    const black = target.closest('.black-key');
    if (black) return { el: black, note: black.dataset.note, flash: true };
    const white = target.closest('[data-note]');
    if (white) return { el: white, note: white.dataset.note, flash: white.classList.contains('blank-key') };
    return null;
  }

  sidebar.addEventListener('pointerdown', function (e) {
    if (e.button !== 0) return;
    const hit = noteFor(e.target);
    if (!hit) return;
    if (hit.flash) pressVisual(hit.el);
    if (getCtx() && ctx.state === 'running') play(hit.note);
    else pending = hit.note;
  });

  document.addEventListener('pointerup', function () {
    unlock();
    if (pending) { play(pending); pending = null; }
  });
  document.addEventListener('touchend', unlock, { passive: true });

  // black keys only make sound; they must not trigger the link they sit inside
  sidebar.addEventListener('click', function (e) {
    if (e.target.closest('.black-key')) {
      e.preventDefault();
      e.stopPropagation();
    }
  });

  // keyboard users: pressing Enter on a key plays its note too
  sidebar.addEventListener('keydown', function (e) {
    if (e.key !== 'Enter') return;
    const white = e.target.closest('[data-note]');
    if (white) { play(white.dataset.note); pressVisual(white); }
  });
})();
