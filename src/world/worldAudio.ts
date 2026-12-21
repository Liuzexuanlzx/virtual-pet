import type { WeatherMode } from './worldData'

type AudioContextConstructor = typeof AudioContext

export type WorldAudioCue = 'enter' | 'wave' | 'pet' | 'play' | 'dance' | 'cheer' | 'point' | 'throw' | 'trick' | 'seat'
export type FootstepSurface = 'grass' | 'stone' | 'wood' | 'path'

export interface WorldAudioDebugState {
  started: boolean
  muted: boolean
  weather: WeatherMode
  rainActive: boolean
  waterLevel: number
  waterPan: number
  motion: { moving: boolean; running: boolean; cadenceMs: number; surface: FootstepSurface }
  lastCue: WorldAudioCue | null
  cueCount: number
  footstepCount: number
  waterDropCount: number
  weatherChangeCount: number
  contextState: AudioContextState | 'unavailable'
}

function createWindBuffer(context: AudioContext) {
  const seconds = 7
  const buffer = context.createBuffer(1, context.sampleRate * seconds, context.sampleRate)
  const channel = buffer.getChannelData(0)
  let low = 0
  let air = 0
  for (let index = 0; index < channel.length; index++) {
    const white = Math.random() * 2 - 1
    low = low * 0.985 + white * 0.015
    air = air * 0.72 + white * 0.28
    channel[index] = (air * 0.62 + low * 2.1) * 0.42
  }
  return buffer
}

function createWaterBuffer(context: AudioContext) {
  const seconds = 4.7
  const buffer = context.createBuffer(1, context.sampleRate * seconds, context.sampleRate)
  const channel = buffer.getChannelData(0)
  let smooth = 0
  for (let index = 0; index < channel.length; index++) {
    const white = Math.random() * 2 - 1
    smooth = smooth * 0.975 + white * 0.025
    channel[index] = (smooth * 1.4 + white * 0.08) * 0.35
  }
  return buffer
}

function createRainBuffer(context: AudioContext) {
  const buffer = context.createBuffer(1, context.sampleRate * 2.5, context.sampleRate)
  const channel = buffer.getChannelData(0)
  let previous = 0
  for (let index = 0; index < channel.length; index++) {
    const white = Math.random() * 2 - 1
    previous = previous * 0.62 + white * 0.38
    channel[index] = previous * 0.48
  }
  return buffer
}

function speciesPitch(species?: string) {
  if (species === 'Bear' || species === 'Chubby') return 0.82
  if (species === 'Bitsy' || species === 'Boo' || species === 'Rabbit' || species === 'Bunny') return 1.14
  if (species === 'Wisp' || species === 'Axolotl') return 1.06
  return 1
}

/**
 * Procedural soundscape and event cues. Audio starts only after the explicit
 * "Enter the meadow" gesture. WebAudio is optional so headless visual tests can
 * still inspect the deterministic cue and mixing state through debugState().
 */
export class WorldAudio {
  private context: AudioContext | null = null
  private master: GainNode | null = null
  private windFilter: BiquadFilterNode | null = null
  private windGain: GainNode | null = null
  private windSource: AudioBufferSourceNode | null = null
  private windModulator: OscillatorNode | null = null
  private rainFilter: BiquadFilterNode | null = null
  private rainGain: GainNode | null = null
  private rainSource: AudioBufferSourceNode | null = null
  private waterFilter: BiquadFilterNode | null = null
  private waterGain: GainNode | null = null
  private waterSource: AudioBufferSourceNode | null = null
  private waterPanner: StereoPannerNode | null = null
  private padGain: GainNode | null = null
  private padTone: OscillatorNode | null = null
  private chirpTimer = 0
  private footstepTimer = 0
  private waterDropTimer = 0
  private muted: boolean
  private disposed = false
  private weather: WeatherMode = 'day'
  private weatherChangeCount = 0
  private waterLevel = 0
  private waterPan = 0
  private moving = false
  private running = false
  private surface: FootstepSurface = 'grass'
  private lastCue: WorldAudioCue | null = null
  private cueCount = 0
  private footstepCount = 0
  private waterDropCount = 0

  constructor(muted = false) {
    this.muted = muted
    try {
      const AudioCtor = (window.AudioContext || (window as typeof window & { webkitAudioContext?: AudioContextConstructor }).webkitAudioContext) as AudioContextConstructor | undefined
      if (!AudioCtor) return
      const context = new AudioCtor()
      this.context = context

      const master = context.createGain()
      master.gain.value = muted ? 0 : 0.2
      master.connect(context.destination)
      this.master = master

      const wind = context.createBufferSource()
      wind.buffer = createWindBuffer(context)
      wind.loop = true
      const windFilter = context.createBiquadFilter()
      windFilter.type = 'bandpass'
      windFilter.frequency.value = 760
      windFilter.Q.value = 0.48
      const windGain = context.createGain()
      windGain.gain.value = 0.012
      const windModulator = context.createOscillator()
      const windModulation = context.createGain()
      windModulator.frequency.value = 0.064 + Math.random() * 0.035
      windModulation.gain.value = 0.0035
      windModulator.connect(windModulation).connect(windGain.gain)
      windModulator.start()
      wind.connect(windFilter).connect(windGain).connect(master)
      wind.start()
      this.windSource = wind
      this.windFilter = windFilter
      this.windGain = windGain
      this.windModulator = windModulator

      const rain = context.createBufferSource()
      rain.buffer = createRainBuffer(context)
      rain.loop = true
      const rainFilter = context.createBiquadFilter()
      rainFilter.type = 'highpass'
      rainFilter.frequency.value = 950
      rainFilter.Q.value = 0.3
      const rainGain = context.createGain()
      rainGain.gain.value = 0
      rain.connect(rainFilter).connect(rainGain).connect(master)
      rain.start()
      this.rainSource = rain
      this.rainFilter = rainFilter
      this.rainGain = rainGain

      const water = context.createBufferSource()
      water.buffer = createWaterBuffer(context)
      water.loop = true
      const waterFilter = context.createBiquadFilter()
      waterFilter.type = 'bandpass'
      waterFilter.frequency.value = 1150
      waterFilter.Q.value = 0.7
      const waterGain = context.createGain()
      waterGain.gain.value = 0
      const waterPanner = context.createStereoPanner()
      water.connect(waterFilter).connect(waterGain).connect(waterPanner).connect(master)
      water.start()
      this.waterSource = water
      this.waterFilter = waterFilter
      this.waterGain = waterGain
      this.waterPanner = waterPanner

      const pad = context.createOscillator()
      pad.type = 'sine'
      pad.frequency.value = 174
      const padGain = context.createGain()
      padGain.gain.value = 0.0025
      pad.connect(padGain).connect(master)
      pad.start()
      this.padTone = pad
      this.padGain = padGain

      this.scheduleChirp()
      this.scheduleWaterDrop()
      void this.resume()
    } catch {
      this.context = null
    }
  }

  async resume() {
    if (!this.context || this.disposed) return false
    try {
      if (this.context.state === 'suspended') await this.context.resume()
      return this.context.state === 'running'
    } catch {
      return false
    }
  }

  private scheduleChirp() {
    const context = this.context
    if (!context || this.disposed) return
    const rainDelay = this.weather === 'rain' ? 13_000 + Math.random() * 9_000 : 0
    const nightDelay = this.weather === 'night' ? 8_500 + Math.random() * 7_000 : 0
    const dayDelay = 3_200 + Math.random() * 5_200
    this.chirpTimer = window.setTimeout(() => {
      if (!this.context || this.disposed) return
      if (this.muted) {
        this.scheduleChirp()
        return
      }
      try {
        const now = context.currentTime
        const night = this.weather === 'night'
        const rain = this.weather === 'rain'
        const oscillator = context.createOscillator()
        const gain = context.createGain()
        oscillator.type = night ? 'triangle' : 'sine'
        const base = night ? 680 + Math.random() * 180 : 1180 + Math.random() * 380
        oscillator.frequency.setValueAtTime(base, now)
        oscillator.frequency.exponentialRampToValueAtTime(base * 1.38, now + 0.09)
        gain.gain.setValueAtTime(0.0001, now)
        gain.gain.exponentialRampToValueAtTime(rain ? 0.006 : night ? 0.009 : 0.018, now + 0.018)
        gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.22)
        oscillator.connect(gain).connect(this.master!)
        oscillator.start(now)
        oscillator.stop(now + 0.24)
      } catch {
        // Audio is an enhancement; unsupported contexts keep the scene silent.
      }
      this.scheduleChirp()
    }, rainDelay || nightDelay || dayDelay)
  }

  private scheduleWaterDrop() {
    if (!this.context || this.disposed) return
    const level = this.waterLevel
    const delay = level > 0.03
      ? 240 + Math.random() * Math.max(140, 720 - level * 520)
      : 1_100 + Math.random() * 1_300
    this.waterDropTimer = window.setTimeout(() => {
      if (!this.context || this.disposed) return
      if (!this.muted && level > 0.03) this.playWaterDrop(level)
      this.scheduleWaterDrop()
    }, delay)
  }

  private playWaterDrop(level: number) {
    const context = this.context
    const output = this.waterPanner || this.master
    if (!context || !output || this.muted) return
    try {
      const now = context.currentTime
      const oscillator = context.createOscillator()
      const gain = context.createGain()
      const base = 470 + Math.random() * 620
      oscillator.type = 'sine'
      oscillator.frequency.setValueAtTime(base * 0.82, now)
      oscillator.frequency.exponentialRampToValueAtTime(base * 1.34, now + 0.045)
      oscillator.frequency.exponentialRampToValueAtTime(base * 0.72, now + 0.16)
      gain.gain.setValueAtTime(0.0001, now)
      gain.gain.exponentialRampToValueAtTime(0.0005 + level * 0.0038, now + 0.012)
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.18)
      oscillator.connect(gain).connect(output)
      oscillator.start(now)
      oscillator.stop(now + 0.2)
      this.waterDropCount += 1
    } catch {
      // Water detail is optional and may be unavailable in restricted browsers.
    }
  }

  private rampGain(gain: GainNode | null, value: number, seconds: number) {
    const context = this.context
    if (!context || !gain) return
    gain.gain.cancelScheduledValues(context.currentTime)
    gain.gain.linearRampToValueAtTime(value, context.currentTime + seconds)
  }

  private tone(startFrequency: number, endFrequency: number, duration: number, level: number, delay = 0, type: OscillatorType = 'sine') {
    const context = this.context
    const master = this.master
    if (!context || !master || this.muted) return
    try {
      const now = context.currentTime + delay
      const oscillator = context.createOscillator()
      const gain = context.createGain()
      oscillator.type = type
      oscillator.frequency.setValueAtTime(Math.max(40, startFrequency), now)
      oscillator.frequency.exponentialRampToValueAtTime(Math.max(40, endFrequency), now + duration * 0.82)
      gain.gain.setValueAtTime(0.0001, now)
      gain.gain.exponentialRampToValueAtTime(level, now + Math.min(0.035, duration * 0.22))
      gain.gain.exponentialRampToValueAtTime(0.0001, now + duration)
      oscillator.connect(gain).connect(master)
      oscillator.start(now)
      oscillator.stop(now + duration + 0.02)
    } catch {
      // Ignore a closed or suspended context.
    }
  }

  private playFootstep() {
    if (!this.context || this.muted) return
    this.footstepCount += 1
    const profile = {
      grass: { level: 0.008, start: 92, end: 58, type: 'sine' as OscillatorType },
      stone: { level: 0.012, start: 210, end: 116, type: 'triangle' as OscillatorType },
      wood: { level: 0.011, start: 170, end: 92, type: 'triangle' as OscillatorType },
      path: { level: 0.009, start: 132, end: 76, type: 'sine' as OscillatorType },
    }[this.surface]
    const level = profile.level * (this.running ? 1.35 : 1)
    this.tone(profile.start + Math.random() * 18, profile.end + Math.random() * 10, 0.07, level, 0, profile.type)
  }

  private restartFootsteps() {
    window.clearTimeout(this.footstepTimer)
    if (!this.moving || this.muted || this.disposed) return
    const cadenceMs = this.running ? 205 : 335
    this.footstepTimer = window.setTimeout(() => {
      this.playFootstep()
      this.restartFootsteps()
    }, cadenceMs)
  }

  setMuted(muted: boolean) {
    this.muted = muted
    const context = this.context
    const master = this.master
    if (!context || !master) return
    master.gain.cancelScheduledValues(context.currentTime)
    master.gain.linearRampToValueAtTime(muted ? 0 : 0.2, context.currentTime + 0.25)
    if (!muted) void context.resume().catch(() => undefined)
    this.restartFootsteps()
  }

  setWeather(weather: WeatherMode) {
    if (weather !== this.weather) this.weatherChangeCount += 1
    this.weather = weather
    const context = this.context
    if (!this.windFilter || !context) return
    const windTarget = weather === 'rain' ? 0.021 : weather === 'night' ? 0.006 : weather === 'sunset' ? 0.01 : 0.012
    const windFrequency = weather === 'rain' ? 1_050 : weather === 'night' ? 430 : weather === 'sunset' ? 620 : 760
    this.windFilter.frequency.linearRampToValueAtTime(windFrequency, context.currentTime + 0.8)
    this.rampGain(this.windGain, windTarget, 0.8)
    this.rampGain(this.rainGain, weather === 'rain' ? 0.045 : 0, 0.9)
    if (this.rainFilter) this.rainFilter.frequency.linearRampToValueAtTime(weather === 'rain' ? 1_350 : 950, context.currentTime + 0.8)
    if (this.padGain) {
      const level = weather === 'night' ? 0.004 : weather === 'rain' ? 0.0015 : 0.0025
      this.padGain.gain.linearRampToValueAtTime(level, context.currentTime + 0.8)
    }
  }

  setWaterProximity(level: number, pan = 0) {
    const wasNearWater = this.waterLevel > 0.03
    this.waterLevel = Math.max(0, Math.min(1, Number.isFinite(level) ? level : 0))
    this.waterPan = Math.max(-1, Math.min(1, Number.isFinite(pan) ? pan : 0))
    if (!this.context) return
    if (this.waterPanner) this.waterPanner.pan.linearRampToValueAtTime(this.waterPan, this.context.currentTime + 0.35)
    this.rampGain(this.waterGain, this.waterLevel * 0.017, 0.7)
    if (this.waterFilter) this.waterFilter.frequency.linearRampToValueAtTime(940 + this.waterLevel * 880, this.context.currentTime + 0.7)
    if (!wasNearWater && this.waterLevel > 0.03) {
      window.clearTimeout(this.waterDropTimer)
      this.playWaterDrop(this.waterLevel)
      this.scheduleWaterDrop()
    }
  }

  setMotion(moving: boolean, running: boolean, surface: FootstepSurface = this.surface) {
    if (this.moving === moving && this.running === running && this.surface === surface) return
    this.moving = moving
    this.running = running
    this.surface = surface
    this.restartFootsteps()
  }

  playCue(cue: WorldAudioCue, species?: string) {
    this.lastCue = cue
    this.cueCount += 1
    if (!this.context || this.muted) return
    const pitch = speciesPitch(species)
    if (cue === 'enter') {
      this.tone(330 * pitch, 660 * pitch, 0.18, 0.024)
      this.tone(660 * pitch, 880 * pitch, 0.22, 0.016, 0.13)
    } else if (cue === 'pet') {
      this.tone(410 * pitch, 540 * pitch, 0.18, 0.018)
      this.tone(245 * pitch, 205 * pitch, 0.28, 0.012, 0.11)
    } else if (cue === 'play') {
      this.tone(520 * pitch, 780 * pitch, 0.15, 0.021)
      this.tone(720 * pitch, 1040 * pitch, 0.16, 0.018, 0.14)
    } else if (cue === 'wave' || cue === 'point') {
      this.tone(390 * pitch, 510 * pitch, 0.16, 0.016)
    } else if (cue === 'seat') {
      this.tone(280, 180, 0.2, 0.012)
    } else if (cue === 'throw') {
      this.tone(760, 210, 0.2, 0.015, 0, 'triangle')
    } else if (cue === 'dance' || cue === 'cheer') {
      this.tone(450, 650, 0.13, 0.018)
      this.tone(650, 920, 0.15, 0.017, 0.12)
      this.tone(920, 720, 0.16, 0.013, 0.25)
    } else if (cue === 'trick') {
      this.tone(500, 980, 0.12, 0.018, 0, 'triangle')
      this.tone(980, 690, 0.16, 0.015, 0.13, 'triangle')
    }
  }

  debugState(): WorldAudioDebugState {
    return {
      started: Boolean(this.context),
      muted: this.muted,
      weather: this.weather,
      rainActive: this.weather === 'rain',
      waterLevel: this.waterLevel,
      waterPan: this.waterPan,
      motion: {
        moving: this.moving,
        running: this.running,
        cadenceMs: this.running ? 205 : 335,
        surface: this.surface,
      },
      lastCue: this.lastCue,
      cueCount: this.cueCount,
      footstepCount: this.footstepCount,
      waterDropCount: this.waterDropCount,
      weatherChangeCount: this.weatherChangeCount,
      contextState: this.context?.state || 'unavailable',
    }
  }

  dispose() {
    this.disposed = true
    window.clearTimeout(this.chirpTimer)
    window.clearTimeout(this.footstepTimer)
    window.clearTimeout(this.waterDropTimer)
    try {
      this.windSource?.stop()
      this.windModulator?.stop()
      this.rainSource?.stop()
      this.waterSource?.stop()
      this.padTone?.stop()
      void this.context?.close()
    } catch {
      // The context may already be closed by the browser.
    }
    this.context = null
    this.master = null
    this.windFilter = null
    this.windGain = null
    this.windSource = null
    this.windModulator = null
    this.rainFilter = null
    this.rainGain = null
    this.rainSource = null
    this.waterFilter = null
    this.waterGain = null
    this.waterSource = null
    this.waterPanner = null
    this.padTone = null
    this.padGain = null
    this.waterDropTimer = 0
  }
}
