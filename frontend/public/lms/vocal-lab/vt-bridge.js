/*  VocalFitness Vocal Tract Lab bridge (v2) — loaded after the original engine.
    postMessage API:
      pt:set-state {state, transition}  full articulatory posture
      pt:play      {steps:[{state, dur}], transition, release}  timed sequence
      pt:stop / pt:clear
    state = {ti, td, c:[[index, diameter]], velum, voice, tenseness, frequency, loudness}
    Constrictions are injected as "virtual touches" so the original engine
    (tract shape, turbulence noise, drawing) treats them exactly like fingers.
    Emits pt:state telemetry (10/s), pt:seq-step, pt:seq-end.
*/
(function (W) {
  var UI = W.UI, AudioSystem = W.AudioSystem, TractUI = W.TractUI, Tract = W.Tract, Glottis = W.Glottis;
  function resumeAudio() {
    try {
      if (AudioSystem && AudioSystem.audioContext
          && AudioSystem.audioContext.state === 'suspended') AudioSystem.audioContext.resume();
    } catch (_) {}
  }

  var VT = { velum: null, cur: null, seq: null, raf: 0 };
  var ABSENT = 3.3;

  var origTractHandle = TractUI.handleTouches.bind(TractUI);
  TractUI.handleTouches = function () {
    origTractHandle();
    if (VT.velum != null) Tract.velumTarget = Math.max(Tract.velumTarget, VT.velum);
  };

  function xy(i, d) {
    var a = TractUI.angleOffset + i * TractUI.angleScale * Math.PI / (Tract.lipStart - 1);
    var r = TractUI.radius - TractUI.scale * d;
    return { x: TractUI.originX - r * Math.cos(a), y: TractUI.originY - r * Math.sin(a) };
  }
  function setConstrictions(list) {
    var keep = [];
    for (var j = 0; j < UI.touchesWithMouse.length; j++) if (!UI.touchesWithMouse[j].virtual) keep.push(UI.touchesWithMouse[j]);
    UI.touchesWithMouse = keep;
    (list || []).forEach(function (c, k) {
      if (c[1] >= ABSENT - 0.05) return;
      var d = c[1] + 0.3, p = xy(c[0], d);
      UI.touchesWithMouse.push({ virtual: true, id: 'vt' + k, startTime: W.time - 1, endTime: 0, fricative_intensity: 1,
        alive: true, x: p.x, y: p.y, index: c[0], diameter: d });
    });
  }
  function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
  function applyState(s) {
    if (!s) return;
    if (typeof s.ti === 'number') TractUI.tongueIndex = clamp(s.ti, TractUI.tongueLowerIndexBound, TractUI.tongueUpperIndexBound);
    if (typeof s.td === 'number') TractUI.tongueDiameter = clamp(s.td, TractUI.innerTongueControlRadius, TractUI.outerTongueControlRadius);
    if (s.c) setConstrictions(s.c);
    VT.velum = typeof s.velum === 'number' ? s.velum : null;
    if (typeof s.voice === 'boolean') {
      W.alwaysVoice = s.voice;
      if (UI && UI.alwaysVoiceButton) UI.alwaysVoiceButton.switchedOn = s.voice;
    }
    if (typeof s.tenseness === 'number') Glottis.UITenseness = clamp(s.tenseness, 0, 1);
    if (typeof s.frequency === 'number') { Glottis.UIFrequency = s.frequency; if (Glottis.intensity === 0) Glottis.smoothFrequency = s.frequency; }
    Glottis.loudness = typeof s.loudness === 'number' ? clamp(s.loudness, 0, 1) : Math.pow(Glottis.UITenseness, 0.25);
    UI.handleTouches();
    VT.cur = s;
  }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function mix(a, b, t) {
    if (!a) return b;
    var out = { voice: t < 0.5 ? a.voice : b.voice, velum: t < 0.5 ? a.velum : b.velum };
    ['ti', 'td', 'tenseness', 'frequency', 'loudness'].forEach(function (k) {
      if (typeof b[k] === 'number') out[k] = typeof a[k] === 'number' ? lerp(a[k], b[k], t) : b[k];
    });
    var idx = {};
    (a.c || []).forEach(function (c) { idx[c[0]] = [c[1], ABSENT]; });
    (b.c || []).forEach(function (c) { idx[c[0]] = [idx[c[0]] ? idx[c[0]][0] : ABSENT, c[1]]; });
    out.c = Object.keys(idx).map(function (k) { return [Number(k), lerp(idx[k][0], idx[k][1], t)]; });
    return out;
  }
  function stopSeq() {
    if (VT.raf) W.cancelAnimationFrame(VT.raf);
    if (VT.seq === 'loud') W.parent.postMessage({ type: 'pt:seq-end' }, '*');
    VT.raf = 0; VT.seq = null;
  }
  function playSeq(steps, transition, release, silent) {
    stopSeq();
    if (!steps || !steps.length) return;
    var tr = transition || 60, t0 = W.performance.now(), from = VT.cur, bounds = [], acc = 0;
    steps.forEach(function (s) { acc += s.dur; bounds.push(acc); });
    resumeAudio();
    VT.seq = silent ? 'silent' : 'loud';
    var lastK = -1;
    function frame(now) {
      var el = now - t0, k = 0;
      while (k < bounds.length && el > bounds[k]) k++;
      if (k >= steps.length) {
        applyState(steps[steps.length - 1].state);
        if (release) applyState({ c: [], voice: false, velum: null });
        if (!silent) W.parent.postMessage({ type: 'pt:seq-end' }, '*');
        VT.raf = 0; VT.seq = null; return;
      }
      var start = k ? bounds[k - 1] : 0, prev = k ? steps[k - 1].state : from;
      var t = Math.min(1, (el - start) / Math.max(1, Math.min(tr, steps[k].dur)));
      applyState(mix(prev, steps[k].state, t));
      if (k !== lastK && !silent) { lastK = k; W.parent.postMessage({ type: 'pt:seq-step', index: k }, '*'); }
      VT.raf = W.requestAnimationFrame(frame);
    }
    VT.raf = W.requestAnimationFrame(frame);
  }

  W.addEventListener('message', function (ev) {
    var d = ev.data || {};
    try {
      if (d.type === 'pt:set-state') {
        stopSeq();
        if (d.transition) playSeq([{ state: d.state, dur: d.transition }], d.transition, false, true); else applyState(d.state);
      } else if (d.type === 'pt:play') playSeq(d.steps, d.transition, d.release);
      else if (d.type === 'pt:stop') stopSeq();
      else if (d.type === 'pt:clear') { stopSeq(); applyState({ c: [], velum: null }); }
      else if (d.type === 'pt:resume') resumeAudio();
    } catch (e) { try { W.console.warn('vt bridge', e); } catch (_) {} }
  });

  W.setInterval(function () {
    try {
      W.parent.postMessage({ type: 'pt:state', state: {
        ti: TractUI.tongueIndex, td: TractUI.tongueDiameter, velum: Tract.velumTarget,
        frequency: Glottis.UIFrequency, tenseness: Glottis.UITenseness, intensity: Glottis.intensity,
        voice: W.alwaysVoice, audio: AudioSystem.audioContext ? AudioSystem.audioContext.state : 'none',
        c: (VT.cur && VT.cur.c) || [], playing: VT.seq === 'loud' } }, '*');
    } catch (_) {}
  }, 100);

  W.requestAnimationFrame(function () {
    try { UI.inAboutScreen = false; W.parent.postMessage({ type: 'pt:ready', v: 2 }, '*'); } catch (_) {}
  });
})(window);
