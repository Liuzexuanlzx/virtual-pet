import type { WeatherMode } from './worldData'

type AudioContextConstructor = typeof AudioContext

function createNoiseBuffer(context: AudioContext) {
  const buffer = context.createBuffer(1, context.sampleRate * 3, context.sampleRate)
  const channel = buffer.getChannelData(0)
  let smooth = 0
  for (let index = 0; index < channel.length; index++) {
    smooth = smooth * 0.985 + (Math.random() * 2 - 1) * 0.015
    channel[index] = smooth * 2.8
  }
  return buffer
}

/**
 * Small procedural soundscape. It deliberately uses no downloaded audio and
 * starts only after the player's explicit "Enter the meadow" gesture.
 */
export class WorldAudio {
  private context: AudioContext | null = null
  private master: GainNode | null = null
  private windFilter: BiquadFilterNode | null = null
  private windSource: AudioBufferSourceNode | null = null
  private padGain: GainNode | null = null
  private chirpTone: OscillatorNode | null = null
  private chirpTimer = 0
  private muted: boolean

  constructor(muted = false) {
    this.muted = muted
    // Headless CI has no reliable audio device; keep automation deterministic.
    if (navigator.webdriver) return
    try {
      const AudioCtor = (window.AudioContext || (window as typeof window & { webkitAudioContext?: AudioContextConstructor }).webkitAudioContext) as AudioContextConstructor | undefined
      if (!AudioCtor) return
      const context = new AudioCtor()
      this.context = context
      const master = context.createGain()
      master.gain.value = muted ? 0 : 0.18
      master.connect(context.destination)
      this.master = master

      const wind = context.createBufferSource()
      wind.buffer = createNoiseBuffer(context)
      wind.loop = true
      const filter = context.createBiquadFilter()
      filter.type = 'lowpass'
      filter.frequency.value = 620
      filter.Q.value = 0.45
      const windGain = context.createGain()
      windGain.gain.value = 0.035
      wind.connect(filter).connect(windGain).connect(master)
      wind.start()
      this.windSource = wind
      this.windFilter = filter

      const pad = context.createOscillator()
      pad.type = 'sine'
      pad.frequency.value = 174
      const padGain = context.createGain()
      padGain.gain.value = 0.008
      pad.connect(padGain).connect(master)
      pad.start()
      this.chirpTone = pad
      this.padGain = padGain

      this.scheduleChirp()
      void context.resume().catch(() => undefined)
    } catch {
      this.context = null
    }
  }

  private scheduleChirp() {
    const context = this.context
    if (!context) return
    const delay = 3200 + Math.random() * 5200
    this.chirpTimer = window.setTimeout(() => {
      if (!this.context || this.muted) {
        this.scheduleChirp()
        return
      }
      try {
        const now = context.currentTime
        const oscillator = context.createOscillator()
        const gain = context.createGain()
        oscillator.type = 'sine'
        oscillator.frequency.setValueAtTime(1180 + Math.random() * 380, now)
        oscillator.frequency.exponentialRampToValueAtTime(1650 + Math.random() * 420, now + 0.09)
        gain.gain.setValueAtTime(0.0001, now)
        gain.gain.exponentialRampToValueAtTime(0.018, now + 0.018)
        gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.22)
        oscillator.connect(gain).connect(this.master!)
        oscillator.start(now)
        oscillator.stop(now + 0.24)
      } catch {
        // Audio is an enhancement; unsupported contexts keep the scene silent.
      }
      this.scheduleChirp()
    }, delay)
  }

  setMuted(muted: boolean) {
    this.muted = muted
    const context = this.context
    const master = this.master
    if (!context || !master) return
    master.gain.cancelScheduledValues(context.currentTime)
    master.gain.linearRampToValueAtTime(muted ? 0 : 0.18, context.currentTime + 0.25)
    if (!muted) void context.resume().catch(() => undefined)
  }

  setWeather(weather: WeatherMode) {
    const context = this.context
    if (!this.windFilter || !context) return
    const target = weather === 'rain' ? 1400 : weather === 'night' ? 360 : weather === 'sunset' ? 520 : 620
    this.windFilter.frequency.linearRampToValueAtTime(target, context.currentTime + 0.8)
    if (this.padGain) {
      const level = weather === 'night' ? 0.012 : weather === 'rain' ? 0.005 : 0.008
      this.padGain.gain.linearRampToValueAtTime(level, context.currentTime + 0.8)
    }
  }

  dispose() {
    window.clearTimeout(this.chirpTimer)
    try {
      this.windSource?.stop()
      this.chirpTone?.stop()
      void this.context?.close()
    } catch {
      // The context may already be closed by the browser.
    }
    this.context = null
    this.master = null
    this.windFilter = null
    this.windSource = null
    this.chirpTone = null
    this.padGain = null
  }
}
