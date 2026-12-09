export const doodleScenes = [
  { id: 'meadow-model', title: 'Meadow', description: 'Windmill, rolling grass and a pond', color: 'meadow', world: 'meadow' },
  { id: 'alpine-model', title: 'Mountain Campsite', description: 'Pine forest, rocky peaks and a lakeside camp', color: 'alpine', world: 'mountain-campsite' },
  { id: 'coast-model', title: 'Lighthouse Coast', description: 'White cliffs, cottages and a turquoise sea', color: 'coast', world: 'lighthouse-coast' },
] as const

export type DoodleScene = typeof doodleScenes[number]
