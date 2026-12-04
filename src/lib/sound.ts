let audio: AudioContext | undefined

export async function playSound(enabled: boolean | undefined, quiet: boolean, kind: 'feed' | 'pet' | 'play') {
  if (!enabled || quiet) return false
  try {
    const AudioCtor = (window.AudioContext || (window as typeof window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext)
    if (!AudioCtor) return false
    if (!audio || audio.state === 'closed') audio = new AudioCtor()
    const context = audio
    await context.resume()
    if (context.state !== 'running') return false
    const pitch = { feed: 523, pet: 392, play: 659 }[kind]
    const oscillator = context.createOscillator()
    const volume = context.createGain()
    const now = context.currentTime
    oscillator.frequency.setValueAtTime(pitch, now)
    oscillator.frequency.setValueAtTime(pitch * 1.25, now + 0.08)
    volume.gain.setValueAtTime(0.12, now)
    volume.gain.exponentialRampToValueAtTime(0.001, now + 0.24)
    oscillator.connect(volume).connect(context.destination)
    oscillator.start(now)
    oscillator.stop(now + 0.24)
    return true
  } catch {
    return false
  }
}
