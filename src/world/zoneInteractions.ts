import type { EmoteAction, WeatherMode } from './worldData'

export type InteractiveZoneId =
  | 'spring-art-studio'
  | 'jacaranda-station'
  | 'autumn-maple-island'
  | 'winter-hot-spring'
  | 'sakura-waterside-room'

export type ZoneStoryEffect =
  | { kind: 'toggle-prop'; open?: boolean }
  | { kind: 'burst' }
  | { kind: 'weather'; weather: WeatherMode }
  | { kind: 'emote'; action: EmoteAction }

export interface ZoneStoryChoice {
  label: string
  next: string
  effects?: ZoneStoryEffect[]
}

export interface ZoneStoryNode {
  id: string
  text: string
  petAction?: EmoteAction
  next?: string
  choices?: ZoneStoryChoice[]
}

export interface ZoneStorySpot {
  id: string
  label: string
  entryNode: string
  speech: string
}

export interface ZoneInteractionSpec {
  zoneId: InteractiveZoneId
  title: string
  poiId: string
  propOpenLabel: string
  propCloseLabel: string
  burstLabel: string
  timePresets: Array<{ weather: Extract<WeatherMode, 'day' | 'sunset' | 'night'>; label: string }>
  spots: ZoneStorySpot[]
  nodes: Record<string, ZoneStoryNode>
}

export const ZONE_INTERACTIONS: Record<InteractiveZoneId, ZoneInteractionSpec> = {
  'spring-art-studio': {
    zoneId: 'spring-art-studio',
    title: 'Spring Art Studio',
    poiId: 'spring-art-studio',
    propOpenLabel: 'Open door',
    propCloseLabel: 'Close door',
    burstLabel: 'Petal shower',
    timePresets: [
      { weather: 'day', label: 'Spring day' },
      { weather: 'sunset', label: 'Rosy dusk' },
      { weather: 'night', label: 'Night' },
    ],
    spots: [
      { id: 'pinkDoor', label: 'Pink arch door', entryNode: 'spring_arch_1', speech: 'Look at the rose-framed doorway!' },
      { id: 'fountain', label: 'Emerald pool', entryNode: 'spring_pool_1', speech: 'The ripples catch the petal reflections!' },
      { id: 'atelier', label: 'Domed easel', entryNode: 'spring_easel_1', speech: 'Let’s mix pastel paint under the glass dome!' },
      { id: 'sakuraBench', label: 'Cherry bench', entryNode: 'spring_bench_1', speech: 'A breeze just swept through the blossoms!' },
    ],
    nodes: {
      spring_arch_1: {
        id: 'spring_arch_1',
        text: 'Welcome to the Spring Art Studio, {pet} says, tapping by the arched rose door. Want to open the studio and step inside together?',
        petAction: 'wave',
        next: 'spring_arch_2',
      },
      spring_arch_2: {
        id: 'spring_arch_2',
        text: 'Warm spring air fills the glass tower courtyard. What shall we try first from our first-person view?',
        petAction: 'cheer',
        choices: [
          { label: 'Swing open the studio door', next: 'spring_arch_open', effects: [{ kind: 'toggle-prop', open: true }, { kind: 'emote', action: 'wave' }] },
          { label: 'Send up a sakura petal shower', next: 'spring_petal_end', effects: [{ kind: 'burst' }, { kind: 'emote', action: 'dance' }] },
          { label: 'Shift to rosy spring sunset', next: 'spring_sunset_end', effects: [{ kind: 'weather', weather: 'sunset' }, { kind: 'emote', action: 'cheer' }] },
        ],
      },
      spring_arch_open: {
        id: 'spring_arch_open',
        text: 'The glass-paned rose door swings wide open, letting dappled cherry shade spill onto the stone stoop.',
        petAction: 'dance',
      },
      spring_pool_1: {
        id: 'spring_pool_1',
        text: '{pet} leans near the emerald garden pond, watching ripples mirror the pink petals overhead.',
        petAction: 'trick',
        next: 'spring_arch_2',
      },
      spring_easel_1: {
        id: 'spring_easel_1',
        text: 'Fresh sky-and-blossom watercolors sit on the wooden easel outside the rotunda. {pet} tilts its head admiring your brushstrokes!',
        petAction: 'cheer',
        next: 'spring_arch_2',
      },
      spring_bench_1: {
        id: 'spring_bench_1',
        text: 'Sitting beneath the cherry branches, {pet} curls beside your bench while petals drift across the path.',
        petAction: 'wave',
        next: 'spring_arch_2',
      },
      spring_petal_end: {
        id: 'spring_petal_end',
        text: 'Swirling pastel petals dance right past your hands and {pet} hops in a joyful circle to catch them!',
      },
      spring_sunset_end: {
        id: 'spring_sunset_end',
        text: 'Peach twilight tints the glass dome warm rose gold while {pet} watches the sky soften.',
      },
    },
  },
  'jacaranda-station': {
    zoneId: 'jacaranda-station',
    title: 'Jacaranda Station',
    poiId: 'jacaranda-station',
    propOpenLabel: 'Open tram',
    propCloseLabel: 'Close tram',
    burstLabel: 'Purple petals',
    timePresets: [
      { weather: 'day', label: 'Sunny day' },
      { weather: 'sunset', label: 'Amber dusk' },
      { weather: 'night', label: 'Night' },
    ],
    spots: [
      { id: 'platform', label: 'Tram platform', entryNode: 'jac_plat_1', speech: 'The summer tram just pulled into the stop!' },
      { id: 'tram', label: 'Violet tram', entryNode: 'jac_tram_1', speech: 'Shall we open the tram boarding doors?' },
      { id: 'canopy', label: 'Blossom canopy', entryNode: 'jac_canopy_1', speech: 'Look how bright the purple jacarandas are!' },
      { id: 'seat', label: 'Station bench', entryNode: 'jac_bench_1', speech: 'Let’s listen to the breeze on the platform.' },
    ],
    nodes: {
      jac_plat_1: {
        id: 'jac_plat_1',
        text: 'Purple jacaranda blooms rain softly onto the stone platform while {pet} trots alongside the classic tram.',
        petAction: 'wave',
        next: 'jac_menu',
      },
      jac_menu: {
        id: 'jac_menu',
        text: 'The boarding bell chimes gently across the summer station. How do we want to interact here?',
        petAction: 'cheer',
        choices: [
          { label: 'Slide open the tram doors', next: 'jac_doors_end', effects: [{ kind: 'toggle-prop', open: true }, { kind: 'emote', action: 'wave' }] },
          { label: 'Shake down a purple blossom shower', next: 'jac_burst_end', effects: [{ kind: 'burst' }, { kind: 'emote', action: 'dance' }] },
          { label: 'Switch to warm station sunset', next: 'jac_sunset_end', effects: [{ kind: 'weather', weather: 'sunset' }, { kind: 'emote', action: 'trick' }] },
        ],
      },
      jac_tram_1: {
        id: 'jac_tram_1',
        text: '{pet} peeks toward the violet tram windows, tail wagging beside the platform stripes.',
        petAction: 'cheer',
        next: 'jac_menu',
      },
      jac_canopy_1: {
        id: 'jac_canopy_1',
        text: 'Violet petals drift across the platform roof as a warm summer gust rolls down the tracks.',
        petAction: 'wave',
        next: 'jac_menu',
      },
      jac_bench_1: {
        id: 'jac_bench_1',
        text: 'Resting on the timber platform bench feels peaceful with {pet} right beside your feet.',
        petAction: 'trick',
        next: 'jac_menu',
      },
      jac_doors_end: {
        id: 'jac_doors_end',
        text: 'The violet tram doors glide smoothly aside, greeting you and {pet} for the next leg of the trip!',
      },
      jac_burst_end: {
        id: 'jac_burst_end',
        text: 'Clouds of lavender petals swirl around your shoulders while {pet} leaps playfully at them!',
      },
      jac_sunset_end: {
        id: 'jac_sunset_end',
        text: 'Golden afternoon rays bathe the purple canopy and platform lamps in honey glow.',
      },
    },
  },
  'autumn-maple-island': {
    zoneId: 'autumn-maple-island',
    title: 'Autumn Maple Island',
    poiId: 'autumn-maple-island',
    propOpenLabel: 'Light lanterns',
    propCloseLabel: 'Dim lanterns',
    burstLabel: 'Maple leaves',
    timePresets: [
      { weather: 'day', label: 'Crisp day' },
      { weather: 'sunset', label: 'Sunset' },
      { weather: 'night', label: 'Night' },
    ],
    spots: [
      { id: 'whitePath', label: 'Timber walkway', entryNode: 'aut_bridge_1', speech: 'The crimson maples frame the bridge!' },
      { id: 'grandPavilion', label: 'Grand pavilion', entryNode: 'aut_pavilion_1', speech: 'Let’s light all the red palace lanterns!' },
      { id: 'pondSide', label: 'Mirror lake', entryNode: 'aut_lake_1', speech: 'See how warm the lanterns look over the lake!' },
      { id: 'smallPavilion', label: 'Waterside kiosk', entryNode: 'aut_kiosk_1', speech: 'Maple leaves are twirling down!' },
    ],
    nodes: {
      aut_bridge_1: {
        id: 'aut_bridge_1',
        text: 'Crossing the wooden causeway onto Autumn Maple Island, crimson leaves rustle beneath {pet}’s paws.',
        petAction: 'wave',
        next: 'aut_menu',
      },
      aut_menu: {
        id: 'aut_menu',
        text: 'Beneath the double-tiered pavilion eaves, red silk lanterns wait for dusk. What should we do?',
        petAction: 'cheer',
        choices: [
          { label: 'Light the pavilion lanterns', next: 'aut_lantern_end', effects: [{ kind: 'toggle-prop', open: true }, { kind: 'emote', action: 'cheer' }] },
          { label: 'Swirl up crimson maple leaves', next: 'aut_leaf_end', effects: [{ kind: 'burst' }, { kind: 'emote', action: 'dance' }] },
          { label: 'Shift to autumn evening glow', next: 'aut_night_end', effects: [{ kind: 'weather', weather: 'night' }, { kind: 'toggle-prop', open: true }] },
        ],
      },
      aut_pavilion_1: {
        id: 'aut_pavilion_1',
        text: 'Standing inside the vermilion pavilion, {pet} looks up at the octagonal rafters and swaying palace lanterns.',
        petAction: 'trick',
        next: 'aut_menu',
      },
      aut_lake_1: {
        id: 'aut_lake_1',
        text: 'Ripples shimmer across the mirror lake while amber maple leaves float past the stone shore.',
        petAction: 'wave',
        next: 'aut_menu',
      },
      aut_kiosk_1: {
        id: 'aut_kiosk_1',
        text: 'The smaller lakeside pavilion catches the slanting sun—a quiet spot for {pet} to catch falling leaves.',
        petAction: 'cheer',
        next: 'aut_menu',
      },
      aut_lantern_end: {
        id: 'aut_lantern_end',
        text: 'All silk palace lanterns bloom with warm amber radiance along the bridge and pavilion eaves!',
      },
      aut_leaf_end: {
        id: 'aut_leaf_end',
        text: 'Crimson and golden maple leaves spiral through the air while {pet} chases every fluttering leaf!',
      },
      aut_night_end: {
        id: 'aut_night_end',
        text: 'Evening settles gently over the mirror lake, making every lit lantern shine like a warm ember.',
      },
    },
  },
  'winter-hot-spring': {
    zoneId: 'winter-hot-spring',
    title: 'Winter Hot Spring',
    poiId: 'winter-hot-spring',
    propOpenLabel: 'Slide shoji',
    propCloseLabel: 'Close shoji',
    burstLabel: 'Snow flurry',
    timePresets: [
      { weather: 'day', label: 'Snow day' },
      { weather: 'sunset', label: 'Winter dusk' },
      { weather: 'night', label: 'Night' },
    ],
    spots: [
      { id: 'engawa', label: 'Engawa veranda', entryNode: 'win_engawa_1', speech: 'Golden hearth light glows behind the shoji!' },
      { id: 'pool', label: 'Hot spring pool', entryNode: 'win_pool_1', speech: 'Warm steam rises right into the snowflakes!' },
      { id: 'plum', label: 'Red plum tree', entryNode: 'win_plum_1', speech: 'Crimson plum blossoms bloom in the snow!' },
      { id: 'lantern', label: 'Stone lantern', entryNode: 'win_lantern_1', speech: 'Look at the little snowman wearing a red scarf!' },
    ],
    nodes: {
      win_engawa_1: {
        id: 'win_engawa_1',
        text: 'Stepping onto the snow-dusted timber engawa, cozy golden light pours through the lattice shoji beside {pet}.',
        petAction: 'wave',
        next: 'win_menu',
      },
      win_menu: {
        id: 'win_menu',
        text: 'Steam drifts up from the mineral spring while flakes swirl under the winter eaves. Try an interaction:',
        petAction: 'cheer',
        choices: [
          { label: 'Slide open the warm shoji doors', next: 'win_shoji_end', effects: [{ kind: 'toggle-prop', open: true }, { kind: 'emote', action: 'wave' }] },
          { label: 'Whip up a sparkling snow flurry', next: 'win_snow_end', effects: [{ kind: 'burst' }, { kind: 'emote', action: 'dance' }] },
          { label: 'Switch to lantern-lit snowy night', next: 'win_night_end', effects: [{ kind: 'weather', weather: 'night' }, { kind: 'emote', action: 'trick' }] },
        ],
      },
      win_pool_1: {
        id: 'win_pool_1',
        text: '{pet} watches soft steam curl off the turquoise hot spring right against the frosty boulders.',
        petAction: 'trick',
        next: 'win_menu',
      },
      win_plum_1: {
        id: 'win_plum_1',
        text: 'Velvety crimson plum petals stand out sharply against the fresh white snow drifts.',
        petAction: 'wave',
        next: 'win_menu',
      },
      win_lantern_1: {
        id: 'win_lantern_1',
        text: 'A tiny snowman wearing a crimson scarf guards the stone path beside the glowing lantern.',
        petAction: 'cheer',
        next: 'win_menu',
      },
      win_shoji_end: {
        id: 'win_shoji_end',
        text: 'The wooden shoji screens slide smoothly apart, spilling warm inn hearth light out onto the veranda!',
      },
      win_snow_end: {
        id: 'win_snow_end',
        text: 'Crisp frosty snowflakes dance past your nose while {pet} hops happily into the flurry!',
      },
      win_night_end: {
        id: 'win_night_end',
        text: 'Indigo snowfall wraps the courtyard in hushed stillness while the lanterns glow amber-gold.',
      },
    },
  },
  'sakura-waterside-room': {
    zoneId: 'sakura-waterside-room',
    title: 'Sakura Waterside Room',
    poiId: 'sakura-waterside-room',
    propOpenLabel: 'Open tea door',
    propCloseLabel: 'Close tea door',
    burstLabel: 'Sakura drift',
    timePresets: [
      { weather: 'day', label: 'Morning' },
      { weather: 'sunset', label: 'Sakura dusk' },
      { weather: 'night', label: 'Night' },
    ],
    spots: [
      { id: 'interior', label: 'Tea veranda', entryNode: 'sak_tea_1', speech: 'Warm tea aroma drifts out from the veranda!' },
      { id: 'bridge', label: 'Arched bridge', entryNode: 'sak_bridge_1', speech: 'Stand with me on the wooden stream bridge!' },
      { id: 'stream', label: 'Clear stream', entryNode: 'sak_stream_1', speech: 'Pink petals float down the stream current!' },
      { id: 'tree', label: 'Blossom canopy', entryNode: 'sak_tree_1', speech: 'Look how soft the pink blossom canopy glows!' },
    ],
    nodes: {
      sak_tea_1: {
        id: 'sak_tea_1',
        text: 'Beside the round-windowed sakura tea house, {pet} greets you on the timber veranda overlooking the stream.',
        petAction: 'wave',
        next: 'sak_menu',
      },
      sak_menu: {
        id: 'sak_menu',
        text: 'Cherry petals drift quietly past the arched bridge and glowing tea room lattice. What would you like to do?',
        petAction: 'cheer',
        choices: [
          { label: 'Slide open the tea room shoji', next: 'sak_doors_end', effects: [{ kind: 'toggle-prop', open: true }, { kind: 'emote', action: 'wave' }] },
          { label: 'Scatter drifting sakura petals', next: 'sak_petal_end', effects: [{ kind: 'burst' }, { kind: 'emote', action: 'dance' }] },
          { label: 'Shift to soft sakura twilight', next: 'sak_sunset_end', effects: [{ kind: 'weather', weather: 'sunset' }, { kind: 'emote', action: 'trick' }] },
        ],
      },
      sak_bridge_1: {
        id: 'sak_bridge_1',
        text: 'From the crest of the arched wooden bridge, you and {pet} can see the tea house reflected in the brook.',
        petAction: 'trick',
        next: 'sak_menu',
      },
      sak_stream_1: {
        id: 'sak_stream_1',
        text: 'Clear water murmurs past mossy stones carrying fallen cherry blossoms toward the pond.',
        petAction: 'wave',
        next: 'sak_menu',
      },
      sak_tree_1: {
        id: 'sak_tree_1',
        text: 'Full clouds of blush blossoms shelter the waterside courtyard in dappled pink sunlight.',
        petAction: 'cheer',
        next: 'sak_menu',
      },
      sak_doors_end: {
        id: 'sak_doors_end',
        text: 'The tea house shoji panels part gently to reveal the warm amber tatami interior inside!',
      },
      sak_petal_end: {
        id: 'sak_petal_end',
        text: 'Soft rose-pink petals shower around the bridge and {pet} twirls with delight!',
      },
      sak_sunset_end: {
        id: 'sak_sunset_end',
        text: 'Warm dusk settles over the sakura canopy as lanterns flicker gently by the brook.',
      },
    },
  },
}

export function isInteractiveZone(zoneId: string): zoneId is InteractiveZoneId {
  return zoneId in ZONE_INTERACTIONS
}

export function interactiveZoneSpec(zoneId: string): ZoneInteractionSpec | null {
  return isInteractiveZone(zoneId) ? ZONE_INTERACTIONS[zoneId] : null
}
