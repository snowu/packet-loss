// Every sound is made here: wind that rises with speed, shoes, cloth, cable, and a pulse that joins in when you flow.
import type { Player, Ev } from './sim/player'

export class Sound {
  private ac: AudioContext | null = null
  private out!: GainNode
  private noise!: AudioBuffer
  private wind!: { g: GainNode; f: BiquadFilterNode }
  private scrape!: { g: GainNode; f: BiquadFilterNode }
  private cable!: { g: GainNode; o: OscillatorNode }
  private music!: GainNode
  private hum!: { g: GainNode; o: OscillatorNode[]; f: BiquadFilterNode; p: StereoPannerNode }
  private tick = 0
  private wet!: { g: GainNode; f: BiquadFilterNode }
  /** how hard it is raining, 0 to 1 */
  rain = 0
  /** and how hard a gust is blowing */
  gust = 0
  private squall!: { g: GainNode; f: BiquadFilterNode }
  private next = 0
  private beat = 0
  private flow = 0
  private foot = 0
  volume = 0.8
  score = true

  start() {
    if (this.ac) { void this.ac.resume(); return }
    try { this.ac = new AudioContext() } catch { return }
    const ac = this.ac
    this.out = ac.createGain(); this.out.gain.value = this.volume
    const c = ac.createDynamicsCompressor(); this.out.connect(c).connect(ac.destination)
    this.noise = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate)
    const d = this.noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1
    const loop = (type: BiquadFilterType, freq: number, q: number) => {
      const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain()
      s.buffer = this.noise; s.loop = true; f.type = type; f.frequency.value = freq; f.Q.value = q; g.gain.value = 0
      s.connect(f).connect(g).connect(this.out); s.start()
      return { f, g }
    }
    this.wind = loop('bandpass', 400, 0.6)
    this.wet = loop('highpass', 1900, 0.3); this.squall = loop('bandpass', 300, 1.4)
    this.scrape = loop('bandpass', 1500, 0.8)
    const o = ac.createOscillator(), g = ac.createGain(), f = ac.createBiquadFilter()
    o.type = 'sawtooth'; f.type = 'bandpass'; f.frequency.value = 1400; f.Q.value = 2; g.gain.value = 0
    o.connect(f).connect(g).connect(this.out); o.start(); this.cable = { g, o }
    const hg = ac.createGain(), hf = ac.createBiquadFilter(), hp = ac.createStereoPanner(); hg.gain.value = 0; hf.type = 'lowpass'; hf.frequency.value = 900; hg.connect(hf).connect(hp).connect(this.out)
    this.hum = { g: hg, f: hf, p: hp, o: [1, 1.012, 2.03].map((k) => { const q = ac.createOscillator(); q.type = 'sawtooth'; q.frequency.value = 92 * k; q.connect(hg); q.start(); return q }) }
    this.music = ac.createGain(); this.music.gain.value = 0.5; this.music.connect(this.out)
    this.next = ac.currentTime + 0.1
  }

  setVolume(v: number) { this.volume = v; if (this.ac) this.out.gain.setTargetAtTime(v, this.ac.currentTime, 0.03) }
  pause(on: boolean) { if (this.ac) void (on ? this.ac.suspend() : this.ac.resume()) }

  private puff(freq: number, q: number, vol: number, len: number, type: BiquadFilterType = 'bandpass', to = freq) {
    const ac = this.ac!, t = ac.currentTime, s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain()
    s.buffer = this.noise; f.type = type; f.Q.value = q
    f.frequency.setValueAtTime(freq, t); f.frequency.exponentialRampToValueAtTime(to, t + len)
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + Math.min(0.012, len / 4)); g.gain.exponentialRampToValueAtTime(0.0001, t + len)
    s.connect(f).connect(g).connect(this.out); s.start(t, Math.random() * 1.5, len + 0.05)
  }
  private thump(freq: number, vol: number, len: number) {
    const ac = this.ac!, t = ac.currentTime, o = ac.createOscillator(), g = ac.createGain()
    o.frequency.setValueAtTime(freq, t); o.frequency.exponentialRampToValueAtTime(freq * 0.4, t + len)
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + len)
    o.connect(g).connect(this.out); o.start(t); o.stop(t + len + 0.02)
  }
  private step(hard: number) {
    const r = 0.88 + Math.random() * 0.24
    this.thump(105 * r, 0.16 * hard, 0.07); this.puff(900 * r, 0.9, 0.17 * hard, 0.06); this.puff(3600 * r, 1.2, 0.045 * hard, 0.03)
  }

  play(e: Ev) {
    if (!this.ac) return
    switch (e.type) {
      case 'jump': this.step(1.1); this.puff(700, 0.7, 0.1, 0.22, 'bandpass', 1500); break
      case 'pad': this.thump(170, 0.5, 0.22); this.puff(500, 0.8, 0.3, 0.4, 'bandpass', 2600); break
      case 'vault': if (e.n > 2) { this.chime(1); break } this.puff(1100, 0.8, 0.26, 0.09); this.thump(150, 0.2, 0.08); this.puff(800, 0.6, 0.14, 0.3, 'bandpass', 1900); if (e.n > 1) this.chime(1); break
      case 'grab': this.puff(1300, 1, 0.3, 0.07); this.thump(120, 0.25, 0.1); break
      case 'climb': case 'wall': this.step(1.2); this.puff(1000, 0.7, 0.12, 0.25, 'bandpass', 1700); break
      case 'walljump': this.step(1.5); this.puff(800, 0.6, 0.2, 0.3, 'bandpass', 2200); break
      case 'slide': this.puff(1400, 0.7, 0.2, 0.2); break
      case 'land': { const k = Math.min(1, e.n / 14); this.thump(95, 0.15 + 0.4 * k, 0.1 + 0.05 * k); this.puff(700, 0.7, 0.12 + 0.2 * k, 0.09); break }
      case 'roll': this.thump(80, 0.5, 0.16); this.puff(420, 0.6, 0.35, 0.45, 'bandpass', 1300); this.chime(2); break
      case 'hard': this.thump(62, 0.9, 0.28); this.puff(260, 0.7, 0.55, 0.2, 'lowpass'); break
      case 'bonk': this.thump(80, 0.5, 0.14); break
      case 'zip': this.puff(2600, 3, 0.22, 0.12); this.thump(210, 0.18, 0.1); break
      case 'fan': this.puff(320, 0.6, 0.34, 1.3, 'bandpass', 1500); this.thump(70, 0.25, 0.4); break
      case 'zipoff': this.puff(900, 0.7, 0.14, 0.25); break
      case 'turn': this.puff(600, 0.7, 0.09, 0.16, 'bandpass', 1400); break
    }
  }

  /** Thunder, late by as long as it takes to get here. */
  thunder(far: number) {
    const ac = this.ac
    if (!ac || ac.state !== 'running') return
    const t = ac.currentTime + far / 340, near = 1 - (far - 230) / 400, s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain()
    s.buffer = this.noise; s.loop = true; s.playbackRate.value = 0.5; f.type = 'lowpass'; f.frequency.setValueAtTime(150 + 420 * near, t); f.frequency.exponentialRampToValueAtTime(70, t + 3.5)
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.35 + 0.5 * near, t + 0.06); g.gain.linearRampToValueAtTime(0.2, t + 0.7); g.gain.linearRampToValueAtTime(0.4, t + 1.1); g.gain.exponentialRampToValueAtTime(0.0001, t + 4.5)
    s.connect(f).connect(g).connect(this.out); s.start(t); s.stop(t + 4.6)
  }

  chime(n: number) {
    if (!this.ac) return
    const t = this.ac.currentTime
    for (let i = 0; i < n; i++) this.tone([659.3, 987.8, 1318.5][i % 3], t + i * 0.07, 0.35, 0.05, 'triangle', this.out)
  }
  gate(last: boolean) {
    if (!this.ac) return
    const t = this.ac.currentTime
    ;(last ? [392, 493.9, 587.3, 784, 987.8] : [587.3, 880]).forEach((f, i) => this.tone(f, t + i * 0.08, last ? 1.4 : 0.5, 0.08, 'triangle', this.out))
  }

  /** The drone: rotors you can place by ear, and a tick that quickens as the trace fills. `far` in metres, `side` from -1 to 1. */
  drone(far: number, side: number, fast: number, trace: number, lit: boolean, dt: number) {
    const ac = this.ac
    if (!ac || ac.state !== 'running') return
    const t = ac.currentTime, h = this.hum
    h.g.gain.setTargetAtTime(far < 60 ? 0.11 / (1 + (far / 7) ** 1.6) : 0, t, 0.08); h.p.pan.setTargetAtTime(side * 0.8, t, 0.08); h.f.frequency.setTargetAtTime(420 + 1500 / (1 + far / 9), t, 0.1)
    h.o.forEach((o, i) => o.frequency.setTargetAtTime([1, 1.012, 2.03][i] * (88 + fast * 5), t, 0.12))
    if (lit && (this.tick -= dt) <= 0) { this.tick = 0.34 - 0.25 * trace; this.tone(880 + 700 * trace, t, 0.06, 0.05, 'square', this.out) }
  }
  noDrone() { if (this.ac) this.hum.g.gain.setTargetAtTime(0, this.ac.currentTime, 0.1) }
  spotted() { if (this.ac) [0, 0.11].forEach((d) => this.tone(1320, this.ac!.currentTime + d, 0.09, 0.09, 'square', this.out)) }
  pick() { if (this.ac) [880, 1318.5, 1760].forEach((f, i) => this.tone(f, this.ac!.currentTime + i * 0.05, 0.28, 0.06, 'triangle', this.out)) }
  ping() { if (this.ac) [0, 0.16].forEach((d) => this.tone(2093, this.ac!.currentTime + d, 0.12, 0.035, 'sine', this.out)) }
  paid() { if (this.ac) [659.3, 880, 1108.7, 1318.5].forEach((f, i) => this.tone(f, this.ac!.currentTime + i * 0.07, 0.35, 0.06, 'triangle', this.out)) }
  lost() { if (this.ac) [784, 587.3, 440].forEach((f, i) => this.tone(f, this.ac!.currentTime + i * 0.09, 0.3, 0.06, 'triangle', this.out)) }
  caught() { if (this.ac) { this.thump(140, 0.6, 0.5); [220, 207.6].forEach((f) => this.tone(f, this.ac!.currentTime, 0.7, 0.09, 'sawtooth', this.out)) } }

  private tone(f: number, t: number, len: number, vol: number, type: OscillatorType, to: AudioNode) {
    const ac = this.ac!, o = ac.createOscillator(), g = ac.createGain()
    o.type = type; o.frequency.value = f
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + Math.min(0.02, len * 0.2)); g.gain.exponentialRampToValueAtTime(0.0001, t + len)
    o.connect(g).connect(to); o.start(t); o.stop(t + len + 0.03)
  }

  update(p: Player, dt: number, stepPhase: number) {
    const ac = this.ac
    if (!ac || ac.state !== 'running') return
    const t = ac.currentTime, v = Math.hypot(p.vel.x, p.vel.y, p.vel.z), k = Math.min(1, v / 18)
    this.wind.g.gain.setTargetAtTime(k * k * 0.42, t, 0.12); this.wind.f.frequency.setTargetAtTime(260 + 900 * k, t, 0.12)
    this.wet.g.gain.setTargetAtTime(this.rain * 0.055 * (1 + this.gust * 0.5), t, 0.3); this.wet.f.frequency.setTargetAtTime(2600 - 1300 * this.rain, t, 0.5) // a downpour is a deeper roar
    this.squall.g.gain.setTargetAtTime(this.gust * 0.2, t, 0.15); this.squall.f.frequency.setTargetAtTime(240 + 420 * this.gust, t, 0.2)
    this.scrape.g.gain.setTargetAtTime(p.mode === 'slide' ? 0.05 + 0.1 * Math.min(1, p.speed / 12) : 0, t, 0.04)
    this.cable.g.gain.setTargetAtTime(p.mode === 'zip' ? 0.05 : 0, t, 0.04); this.cable.o.frequency.setTargetAtTime(90 + v * 16, t, 0.08)
    const f = Math.floor(stepPhase / Math.PI + 0.5)
    if (f !== this.foot) { this.foot = f; if ((p.mode === 'ground' && p.speed > 1.5 && !p.crouched && p.rollT <= 0) || p.mode === 'wall') this.step(0.45 + 0.5 * Math.min(1, p.speed / 10)) }
    // the score: a slow pad always, a pulse and a bass once you are moving well
    this.flow += ((p.speed > 8.5 ? 1 : p.speed > 6 ? 0.4 : 0) - this.flow) * (1 - Math.exp(-dt * (p.speed > 6 ? 0.55 : 1.4)))
    while (this.next < t + 0.15) {
      const n = this.beat++, len = 60 / 124 / 2, at = Math.max(this.next, t), bar = Math.floor(n / 16) % 4
      const root = [110, 87.31, 130.81, 98][bar], chord = [[0, 3, 7, 14], [0, 4, 7, 14], [0, 4, 7, 11], [0, 5, 7, 14]][bar]
      if (this.score) {
        if (n % 16 === 0) chord.forEach((c) => this.tone(root * 2 * 2 ** (c / 12), at, len * 17, 0.035, 'triangle', this.music))
        const fl = this.flow
        if (fl > 0.15) this.tone(root * 4 * 2 ** (chord[[0, 2, 1, 3, 2, 0, 3, 1][n % 8]] / 12), at, 0.22, 0.05 * fl, 'square', this.music)
        if (fl > 0.4 && n % 2 === 0) this.tone(root / 2, at, 0.2, 0.2 * fl, 'triangle', this.music)
        if (fl > 0.6 && n % 4 === 0) { const o = ac.createOscillator(), g = ac.createGain(); o.frequency.setValueAtTime(130, at); o.frequency.exponentialRampToValueAtTime(42, at + 0.1); g.gain.setValueAtTime(0.42 * fl, at); g.gain.exponentialRampToValueAtTime(0.0001, at + 0.2); o.connect(g).connect(this.music); o.start(at); o.stop(at + 0.22) }
      }
      this.next = at + len
    }
  }
}
