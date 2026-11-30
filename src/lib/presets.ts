export function savePreset<T>(presets: { name: string; value: T }[] = [], preset: { name: string; value: T }) {
  const remaining = presets.filter(item => item.name !== preset.name)
  return [...remaining, { ...preset, value: structuredClone(preset.value) }].slice(-12)
}
