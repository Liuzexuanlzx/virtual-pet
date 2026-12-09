export const PLAYER_COLLISION_RADIUS = 0.38

export function petCollisionRadius(customOrSize) {
  const raw = typeof customOrSize === 'number' ? customOrSize : customOrSize?.size
  const size = Math.max(0.7, Math.min(1.4, Number(raw) || 0.86))
  return 0.42 + size * 0.2
}
