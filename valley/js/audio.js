/* 全部声音现场合成：风、冰晶的叮声、八音盒《平安夜》、烟花。 */
(function () {
  'use strict';
  let ac = null, master, wet, dry, warp, wind, on = true, playing = false, idx = 0, nextT = 0, timer = 0;
  const hz = (m) => 440 * Math.pow(2, (m - 69) / 12);
  const PENTA = [72, 74, 76, 79, 81, 84, 86, 88, 91, 93, 96];

  /* 《平安夜》（Gruber, 1818，公有领域）：[音高, 拍数] */
  const MEL = [
    [67, 1.5], [69, .5], [67, 1], [64, 3], [67, 1.5], [69, .5], [67, 1], [64, 3], [74, 2], [74, 1], [71, 3], [72, 2], [72, 1], [67, 3],
    [69, 2], [69, 1], [72, 1.5], [71, .5], [69, 1], [67, 1.5], [69, .5], [67, 1], [64, 3], [69, 2], [69, 1], [72, 1.5], [71, .5], [69, 1], [67, 1.5], [69, .5], [67, 1], [64, 3],
    [74, 2], [74, 1], [77, 1.5], [74, .5], [71, 1], [72, 3], [76, 3], [72, 1], [67, 1], [64, 1], [67, 1.5], [65, .5], [62, 1], [60, 3], [60, 3]];
  const C = [48, 55, 60, 64], G = [43, 55, 59, 62], F = [41, 53, 57, 60];
  const CH = [C, C, C, C, G, G, C, C, F, F, C, C, F, F, C, C, G, G, C, C, C, G, C, C];
  const BEAT = 0.62, SCORE = [];
  let b = 0;
  for (const [m, d] of MEL) { SCORE.push({ t: b, m: m + 12, v: .30, k: 'mel' }); b += d; }
  CH.forEach((c, i) => { [c[1], c[2], c[3]].forEach((m, j) => SCORE.push({ t: i * 3 + j, m: m + 12, v: .085, k: 'arp' })); SCORE.push({ t: i * 3, m: c, v: .055, k: 'pad' }); });
  SCORE.sort((x, y) => x.t - y.t);
  const LEN = 24 * 3 + 3;

  function start() {
    if (ac) { if (ac.state === 'suspended' && on) ac.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    try { ac = new AC(); } catch (e) { return; }
    master = ac.createGain(); master.gain.value = on ? .9 : 0;
    const lim = ac.createDynamicsCompressor(); lim.threshold.value = -12; lim.ratio.value = 5;
    warp = ac.createBiquadFilter(); warp.type = 'lowpass'; warp.frequency.value = 18000; warp.Q.value = .4;
    warp.connect(master); master.connect(lim); lim.connect(ac.destination);
    dry = ac.createGain(); dry.gain.value = .75; dry.connect(warp);
    const n = Math.floor(ac.sampleRate * 3.6), ir = ac.createBuffer(2, n, ac.sampleRate);
    for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); let lp = 0; for (let i = 0; i < n; i++) { const t = i / n; lp += ((Math.random() * 2 - 1) - lp) * (.75 - .6 * t); d[i] = lp * Math.pow(1 - t, 3.2) * (i < 900 ? i / 900 : 1); } }
    const conv = ac.createConvolver(); conv.buffer = ir;
    wet = ac.createGain(); wet.gain.value = .85; wet.connect(conv); conv.connect(warp);
    // 风
    const wb = ac.createBuffer(1, ac.sampleRate * 4, ac.sampleRate), wd = wb.getChannelData(0); let v = 0;
    for (let i = 0; i < wd.length; i++) { v = v * .985 + (Math.random() * 2 - 1) * .06; wd[i] = v; }
    const ws = ac.createBufferSource(); ws.buffer = wb; ws.loop = true;
    const bp = ac.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 420; bp.Q.value = .7;
    const lfo = ac.createOscillator(), lg = ac.createGain(); lfo.frequency.value = .07; lg.gain.value = 190; lfo.connect(lg); lg.connect(bp.frequency); lfo.start();
    wind = ac.createGain(); wind.gain.value = 0; ws.connect(bp); bp.connect(wind); wind.connect(warp); ws.start();
    timer = setInterval(pump, 120);
  }
  function out(t, pan, w, d) {
    const g = ac.createGain(); let n = g;
    if (ac.createStereoPanner) { const p = ac.createStereoPanner(); p.pan.value = pan || 0; g.connect(p); n = p; }
    const a = ac.createGain(), c = ac.createGain(); a.gain.value = d === undefined ? 1 : d; c.gain.value = w === undefined ? .5 : w;
    n.connect(a); a.connect(dry); n.connect(c); c.connect(wet);
    return g;
  }
  /* 钢片琴：基音 + 两个不谐和泛音，衰减各不相同 */
  function bell(m, t, v, pan, len) {
    if (!ac) return;
    t = Math.max(t || 0, ac.currentTime); const f = hz(m), g = out(t, pan, .55), L = len || 2.4;
    [[1, 1, L], [2.01, .16, L * .5], [3.98, .20, L * .22], [9.1, .05, .09]].forEach(([r, a, d]) => {
      if (f * r > 16000) return;
      const o = ac.createOscillator(), e = ac.createGain(); o.frequency.value = f * r;
      e.gain.setValueAtTime(0, t); e.gain.linearRampToValueAtTime(v * a, t + .004); e.gain.exponentialRampToValueAtTime(.0001, t + d);
      o.connect(e); e.connect(g); o.start(t); o.stop(t + d + .05);
    });
  }
  function pad(ms, t, v, len) {
    if (!ac) return;
    const g = out(t, 0, .8, .5), f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 900; f.connect(g);
    ms.forEach((m, i) => [-4, 5].forEach((ct) => {
      const o = ac.createOscillator(), e = ac.createGain(); o.type = 'sawtooth'; o.frequency.value = hz(m); o.detune.value = ct + i;
      e.gain.setValueAtTime(0, t); e.gain.linearRampToValueAtTime(v * .34, t + len * .35); e.gain.linearRampToValueAtTime(0, t + len * 1.25);
      o.connect(e); e.connect(f); o.start(t); o.stop(t + len * 1.3);
    }));
  }
  function noise(t, dur, v, f0, f1, pan) {
    const n = Math.floor(ac.sampleRate * dur), bf = ac.createBuffer(1, n, ac.sampleRate), d = bf.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 2.4);
    const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = out(t, pan, .7, .6); s.buffer = bf; f.type = 'lowpass';
    f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + dur); g.gain.value = v; s.connect(f); f.connect(g); s.start(t);
  }
  function pump() {
    if (!playing || ac.state !== 'running') return;
    while (nextT + SCORE[idx].t * BEAT < ac.currentTime + .5) {
      const s = SCORE[idx], t = Math.max(ac.currentTime + .01, nextT + s.t * BEAT + (s.k === 'mel' ? Math.random() * .012 : 0));
      if (s.k === 'pad') pad(s.m, t, s.v, BEAT * 3); else bell(s.m, t, s.v, s.k === 'mel' ? .08 : -.2, s.k === 'mel' ? 2.8 : 1.6);
      if (++idx >= SCORE.length) { idx = 0; nextT += LEN * BEAT; }
    }
  }
  const ok = () => ac && on && ac.state === 'running';
  window.Sound = {
    start,
    song() { if (!ac || playing) return; playing = true; idx = 0; nextT = ac.currentTime + 1.2; },
    ambience(v) { if (ac) wind.gain.setTargetAtTime(v, ac.currentTime, 1.2); },
    freeze(k) { if (ac) warp.frequency.setTargetAtTime(18000 * Math.pow(420 / 18000, k), ac.currentTime, .15); },
    layer(i, seed) { // 换一个字：一声和弦
      if (!ok()) return; const t = ac.currentTime, roots = [[60, 67, 72, 76], [57, 64, 69, 72], [53, 60, 65, 69], [55, 62, 67, 71], [52, 59, 64, 67]], c = roots[(i + seed) % 5];
      pad(c.slice(0, 3), t, .10, 3.2); c.forEach((m, j) => bell(m + 12, t + j * .09, .13, (j - 1.5) * .25, 3.4));
    },
    ping(v) { if (ok()) bell(PENTA[Math.floor(Math.random() * PENTA.length)] + 12, 0, v || .035, Math.random() * 1.4 - .7, 1.1); },
    chime(k) { if (ok()) { const t = ac.currentTime; [0, 2, 4, 7].forEach((j, i) => bell(PENTA[(j + k) % PENTA.length], t + i * .07, .11, (i - 1.5) * .3, 2.4)); } },
    lightUp() {
      if (!ok()) return; const t = ac.currentTime; noise(t, 2.6, .22, 300, 40, 0); pad([48, 55, 60, 64, 67], t, .17, 5);
      const g = [60, 64, 67, 71, 72, 76, 79, 83, 84, 88, 91, 95, 96]; g.slice().reverse().forEach((m, i) => bell(m, t + i * .16, .10, Math.sin(i) * .6, 2.6));
    },
    boom(pan, d) { if (ok()) { const t = ac.currentTime + d; noise(t, 1.5, .34, 900, 60, pan); noise(t + .28, 1.3, .035, 9000, 3000, pan); } },
    /* 走路时的小声音 */
    fx(n) {
      if (!ok()) return; const t = ac.currentTime, r = Math.random;
      if (n === 'step') { noise(t, .10, .10 + r() * .04, 2600 + r() * 900, 500, r() * .2 - .1); noise(t + .045, .09, .06, 1500, 300, 0); }
      else if (n === 'skate') { noise(t, .46, .042, 7200, 1500, r() * .3 - .15); noise(t + .05, .22, .022, 2600, 700, 0); }
      else if (n === 'brake') { noise(t, .75, .11, 8200, 1300, 0); noise(t, .5, .08, 2400, 300, 0); }
      else if (n === 'write') noise(t, .13, .030 + r() * .02, 3400 + r() * 1600, 1100, r() * .3 - .15);
      else if (n === 'wood') { noise(t, .06, .10 + r() * .03, 900, 160, r() * .2 - .1); bell(36 + r() * 2, t, .03, 0, .10); }
      else if (n === 'door') { noise(t, .35, .05, 1400, 500, .2); noise(t + .30, .10, .30, 500, 90, .2); bell(91, t + .1, .035, .3, .9); bell(96, t + .19, .03, .3, .9); }
      else if (n === 'log') { noise(t, .12, .22, 900, 140, -.2); for (let i = 0; i < 9; i++) noise(t + .1 + r() * .7, .03, .10, 4200, 1000, r() * .5 - .4); }
      else if (n === 'sip') { noise(t, .28, .03, 1800, 3200, 0); bell(55, t + .34, .05, 0, .16); }
      else if (n === 'cloth') noise(t, .34, .045, 2200, 600, 0);
      else if (n === 'crunch') for (const d of [0, .09, .17, .30]) noise(t + d, .05, .13, 3600, 700, 0);
      else if (n === 'page') { noise(t, .22, .06, 5200, 1500, .1); noise(t + .16, .06, .05, 1800, 500, .1); }
      else if (n === 'purr') for (let i = 0; i < 44; i++) noise(t + i * .045, .035, .05 * Math.sin((i + 1) / 45 * Math.PI) * (i % 22 < 12 ? 1 : .6), 260, 90, 0);
      else if (n === 'box') [76, 76, 76, 0, 76, 76, 76, 0, 76, 79, 72, 74, 76, 0, 0, 0, 77, 77, 77, 77, 77, 76, 76, 76, 79, 79, 77, 74, 72].forEach((m, i) => m && bell(m + 12, t + .25 + i * .255, .085, .15, 1.3)); // 《铃儿响叮当》（1857，公有领域）
      else if (n === 'roll') { noise(t, .26, .075, 1500 + r() * 500, 240, r() * .2 - .1); noise(t + .09, .16, .035, 3600, 900, 0); }
      else if (n === 'pat') for (const d of [0, .13, .24]) noise(t + d, .09, .16 - d * .3, 1500 + r() * 400, 220, 0);
      else if (n === 'pop') { noise(t, .06, .10, 2200, 500, 0); bell(79 + Math.floor(r() * 3) * 5, t + .02, .07, 0, 1); }
      else if (n === 'ice') { noise(t, .16, .14, 3000, 400, 0); bell(89, t, .02, 0, .5); }
      else if (n === 'jump') noise(t, .14, .05, 900, 2200, 0);
      else if (n === 'throw') noise(t, .18, .05, 1200, 3200, 0);
      else if (n === 'splat') { noise(t, .16, .20, 2200, 260, 0); noise(t + .03, .22, .05, 5200, 1200, 0); }
      else if (n === 'rustle') for (let i = 0; i < 5; i++) noise(t + i * .07 + r() * .04, .22, .05, 4200, 900, r() * .6 - .3);
      else if (n === 'knock') for (const d of [0, .17, .34]) { noise(t + d, .07, .42, 620, 140, 0); bell(43, t + d, .12, 0, .12); }
      else if (n === 'gift') { noise(t, .3, .06, 5000, 1500, 0); [79, 84, 88, 91].forEach((m, i) => bell(m, t + .18 + i * .08, .10, (i - 1.5) * .3, 2)); }
      else if (n === 'crackle') noise(t, .03 + r() * .03, .05 + r() * .07, 3800, 900, r() * .5 - .25);
    },
    whoosh() { if (ok()) noise(ac.currentTime, .9, .05, 700, 2600, 0); },
    toggle() { on = !on; if (!ac && on) start(); if (ac) { if (on) ac.resume(); master.gain.setTargetAtTime(on ? .9 : 0, ac.currentTime, .08); } return on; },
    hidden(h) { if (!ac) return; if (h) ac.suspend(); else if (on) { ac.resume(); if (playing) { idx = 0; nextT = ac.currentTime + .8; } } },
  };
})();
