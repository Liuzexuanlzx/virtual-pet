let audio: AudioContext | undefined

export function playSound(enabled: boolean | undefined, quiet: boolean, kind: 'feed' | 'pet' | 'play') {
  if (!enabled || quiet) return
  try {
    audio ??= new AudioContext()
    const context = audio
    void context.resume().then(() => {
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
