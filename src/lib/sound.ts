let audio: AudioContext | undefined

export function playSound(enabled: boolean | undefined, quiet: boolean, kind: 'feed' | 'pet' | 'play' | 'tap' | 'snap') {
  if (!enabled || quiet) return
  try {
    audio ??= new AudioContext()
    const context = audio
    void context.resume().then(() => {
      if (kind === 'tap' || kind === 'snap') {
        const now = context.currentTime
        const base = kind === 'tap' ? 640 : 440
        for (const [ratio, gain, decay] of [[1,0.052,0.062],[2.38,0.018,0.035],[3.9,0.007,0.02]]) {
          const tone = context.createOscillator()
          const env = context.createGain()
          tone.frequency.setValueAtTime(base*ratio, now)
          tone.frequency.exponentialRampToValueAtTime(base*ratio*0.82, now+decay)
          env.gain.setValueAtTime(0.0001,now)
          env.gain.exponentialRampToValueAtTime(gain,now+0.002)
          env.gain.exponentialRampToValueAtTime(0.0001,now+decay)
          tone.connect(env).connect(context.destination)
          tone.start(now)
          tone.stop(now+decay)
        }
        return
      }
      const pitch = { feed: 523, pet: 392, play: 659 }[kind]
      const oscillator = context.createOscillator()
      const volume = context.createGain()
      const now = context.currentTime
      oscillator.frequency.setValueAtTime(pitch, now)
      oscillator.frequency.setValueAtTime(pitch * 1.25, now + 0.08)
      volume.gain.setValueAtTime(0.08, now)
      volume.gain.exponentialRampToValueAtTime(0.001, now + 0.24)
      oscillator.connect(volume).connect(context.destination)
      oscillator.start(now)
      oscillator.stop(now + 0.24)
    }).catch(() => undefined)
  } catch { /* Audio is optional. */ }
}
