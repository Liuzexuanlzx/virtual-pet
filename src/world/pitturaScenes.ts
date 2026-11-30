export type PitturaSceneKind = 'interior' | 'world'

export interface PitturaScene {
  id: string
  title: string
  subtitle: string
  description: string
  kind: PitturaSceneKind
  accent: string
  soft: string
  sourceFile: string
  sourceDirectory: 'pittura' | 'legacy'
  outputFile: string
}

export const PITTURA_SCENES: PitturaScene[] = [
  {
    id: 'spring-art-studio',
    title: 'Spring Art Studio',
    subtitle: 'Glass-domed studio tower',
    description: 'A bright art studio with cherry blossoms, brass details, animated doors and a pair of interactive pets.',
    kind: 'interior',
    accent: '#b96779',
    soft: '#f2dce1',
    sourceFile: 'spring-art-studio.html',
    sourceDirectory: 'pittura',
    outputFile: 'spring-art-studio.html',
  },
  {
    id: 'summer-jacaranda-station',
    title: 'Summer Jacaranda Station',
    subtitle: 'Purple-bloom tram platform',
    description: 'A sunlit station wrapped in jacaranda trees, animated tram doors, petals and street-level activity.',
    kind: 'world',
    accent: '#6f73b7',
    soft: '#e3e4f5',
    sourceFile: 'summer-jacaranda-station.html',
    sourceDirectory: 'pittura',
    outputFile: 'summer-jacaranda-station.html',
  },
  {
    id: 'autumn-maple-island',
    title: 'Autumn Maple Island',
    subtitle: 'Lantern pavilion retreat',
    description: 'A warm maple island with a reflective lake, hanging lanterns, drifting leaves and a sheltered pavilion.',
    kind: 'world',
    accent: '#ad653f',
    soft: '#f2dfd1',
    sourceFile: 'autumn-maple-island.html',
    sourceDirectory: 'pittura',
    outputFile: 'autumn-maple-island.html',
  },
  {
    id: 'winter-hot-spring',
    title: 'Winter Hot Spring',
    subtitle: 'Snowfall courtyard',
    description: 'A quiet winter courtyard with moving water, steam, snow and warm interior lighting.',
    kind: 'world',
    accent: '#637e91',
    soft: '#dde7ed',
    sourceFile: 'snow-night-hot-spring.html',
    sourceDirectory: 'legacy',
    outputFile: 'winter-hot-spring.html',
  },
  {
    id: 'sakura-waterside-room',
    title: 'Sakura Waterside Room',
    subtitle: 'Pink blossom refuge',
    description: 'A waterside room framed by cherry blossoms and soft pink light, with two companion spaces.',
    kind: 'interior',
    accent: '#bc7188',
    soft: '#f3dfe5',
    sourceFile: 'two_pets_place_1_sakura.html',
    sourceDirectory: 'legacy',
    outputFile: 'sakura-waterside-room.html',
  },
  {
    id: 'desktop-pet-room',
    title: 'Desktop Pet Room',
    subtitle: 'Furniture and care sandbox',
    description: 'A warmer room editor with movable furniture, wall and floor themes, food props and direct pet interactions.',
    kind: 'interior',
    accent: '#8b6e4e',
    soft: '#eee3d5',
    sourceFile: 'desktop-pet-room.html',
    sourceDirectory: 'pittura',
    outputFile: 'desktop-pet-room.html',
  },
  {
    id: 'fluffy-mochi-studio',
    title: 'Fluffy Mochi Pet Studio',
    subtitle: 'Ten soft-fur companions',
    description: 'A tactile companion studio with layered fur shells, expressions, accessories, feeding and touch interactions.',
    kind: 'interior',
    accent: '#d77942',
    soft: '#f3dfce',
    sourceFile: 'fluffy-mochi-studio.html',
    sourceDirectory: 'pittura',
    outputFile: 'fluffy-mochi-studio.html',
  },
]

export function sceneById(id: string | undefined) {
  return PITTURA_SCENES.find(scene => scene.id === id)
}

export function sceneUrl(scene: PitturaScene) {
  return import.meta.env.DEV
    ? `/scene-prototypes/${scene.outputFile}`
    : `/pittura/${scene.outputFile}`
}
