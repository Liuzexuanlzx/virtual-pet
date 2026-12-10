// Include the animated body silhouette and swinging limbs, not only the torso.
export const PLAYER_COLLISION_RADIUS = 0.46

export function petCollisionRadius(customOrSize) {
  const raw = typeof customOrSize === 'number' ? customOrSize : customOrSize?.size
  const size = Math.max(0.7, Math.min(1.4, Number(raw) || 0.86))
  // Pets have wider ears, paws and tails than a circular torso-only proxy.
  return 0.5 + size * 0.24
}
