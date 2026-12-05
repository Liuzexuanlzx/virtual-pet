import type { PetCustom, Species } from '../types/pet'

export type ParkSceneId =
  | 'spring-art-studio'
  | 'summer-jacaranda-station'
  | 'autumn-maple-island'
  | 'winter-hot-spring'
  | 'sakura-waterside-room'

export interface ParkSceneInfo {
  id: ParkSceneId
  label: string
  tagline: string
  skyTop: string
  skyBottom: string
  accent: string
  sceneDetail: string
}

export const PARK_SCENES: ParkSceneInfo[] = [
  {
    id: 'spring-art-studio',
    label: 'Spring Art Studio',
    tagline: 'Glass-domed spring studio tower with blossoms and brass details',
    skyTop: '#d7eef7',
    skyBottom: '#f7efd8',
    accent: '#b96779',
    sceneDetail: 'the glass-domed studio tower and spring blossoms',
  },
  {
    id: 'summer-jacaranda-station',
    label: 'Jacaranda Station',
    tagline: 'Sunlit Kunming jacaranda tram platform with drifting violet blooms',
    skyTop: '#d9cef2',
    skyBottom: '#f5e4ef',
    accent: '#6f73b7',
    sceneDetail: 'the purple jacaranda trees beside the tram platform',
  },
  {
    id: 'autumn-maple-island',
    label: 'Autumn Maple Island',
    tagline: 'Twin lantern pavilions over a reflective crimson maple lake',
    skyTop: '#f5d2b0',
    skyBottom: '#f8e6c8',
    accent: '#ad653f',
    sceneDetail: 'the twin maple pavilions and glowing lakeside lanterns',
  },
  {
    id: 'winter-hot-spring',
    label: 'Winter Hot Spring',
    tagline: 'Snowfall courtyard with warm cedar onsen steam and glowing lights',
    skyTop: '#cad8eb',
    skyBottom: '#eef4fa',
    accent: '#637e91',
    sceneDetail: 'the gentle snowfall and warm rising onsen steam',
  },
  {
    id: 'sakura-waterside-room',
    label: 'Sakura Waterside',
    tagline: 'Cherry-blossom waterside cottage framed in soft pink light',
    skyTop: '#f8dce8',
    skyBottom: '#fff3e8',
    accent: '#bc7188',
    sceneDetail: 'the drifting sakura petals over the waterside cottage',
  },
]

export type ParkActivityId = 'ball' | 'bubbles' | 'feather' | 'yarn' | 'duet'

export interface ParkActivity {
  id: ParkActivityId
  label: string
  memoryTitle: string
  shortDesc: string
  gain: number
}

export const PARK_ACTIVITIES: ParkActivity[] = [
  { id: 'ball', label: 'Play ball', memoryTitle: 'Play ball', shortDesc: 'Bounce a soft clay ball back and forth', gain: 10 },
  { id: 'bubbles', label: 'Blow bubbles', memoryTitle: 'Shared play in Sunny Meadow', shortDesc: 'Chase iridescent soap bubbles together', gain: 10 },
  { id: 'feather', label: 'Feather chase', memoryTitle: 'Shared play in Sunny Meadow', shortDesc: 'Leap after a floating meadow feather', gain: 10 },
  { id: 'yarn', label: 'Yarn toss', memoryTitle: 'Shared play in Sunny Meadow', shortDesc: 'Roll a cozy yarn ball across the floor', gain: 10 },
  { id: 'duet', label: 'Sing a duet', memoryTitle: 'Sing a duet', shortDesc: 'Hum a gentle little melody side by side', gain: 10 },
]

export interface ParkFriendProfile {
  name: string
  species: Species
  color: string
  accessory: PetCustom['accessory']
  accessoryColor: string
  personalityTag: string
  shyFirstVisit: boolean
  traits: [number, number, number, number]
  bio: string
}

export const PARK_FRIENDS: ParkFriendProfile[] = [
  {
    name: 'Luna',
    species: 'MochiSnowBunny',
    color: '#ffffff',
    accessory: 'Flower crown',
    accessoryColor: '#f3a4b8',
    personalityTag: 'Gentle & Shy',
    shyFirstVisit: true,
    traits: [35, 32, 74, 48],
    bio: 'Soft-spoken bunny who warms up fast once you share a snack.',
  },
  {
    name: 'Milo',
    species: 'MochiCorgi',
    color: '#e8a258',
    accessory: 'Star shades',
    accessoryColor: '#e8a838',
    personalityTag: 'Bouncy & Cheeky',
    shyFirstVisit: false,
    traits: [88, 84, 78, 52],
    bio: 'Always ready for a game of ball or a spontaneous bubble race.',
  },
  {
    name: 'Cleo',
    species: 'MochiCalico',
    color: '#fff8ee',
    accessory: 'Beret',
    accessoryColor: '#c96f55',
    personalityTag: 'Warm & Poetic',
    shyFirstVisit: false,
    traits: [52, 68, 86, 72],
    bio: 'Notices every drifting petal and loves humming quiet duets.',
  },
]

export interface PersonalityArchetype {
  title: string
  badge: string
  styleHint: string
  dominantAxis: 'energy' | 'sociability' | 'curiosity' | 'independence'
  highEnergy: boolean
  highSocial: boolean
  highCurious: boolean
  highIndependent: boolean
}

/** Derive a rich personality archetype from the 4 Customize sliders [Energy, Sociability, Curiosity, Independence]. */
export function derivePersonalityArchetype(traits: [number, number, number, number]): PersonalityArchetype {
  const [energy, sociability, curiosity, independence] = traits
  const highEnergy = energy >= 60
  const highSocial = sociability >= 60
  const highCurious = curiosity >= 60
  const highIndependent = independence >= 60

  const entries: Array<['energy' | 'sociability' | 'curiosity' | 'independence', number]> = [
    ['energy', energy],
    ['sociability', sociability],
    ['curiosity', curiosity],
    ['independence', independence],
  ]
  entries.sort((a, b) => b[1] - a[1])
  const dominantAxis = entries[0][0]

  if (highEnergy && highSocial) {
    return {
      title: 'Sunbeam Cheerleader',
      badge: 'Lively · Outgoing',
      styleHint: 'Speaks with bright enthusiasm and invites friends right away.',
      dominantAxis,
      highEnergy,
      highSocial,
      highCurious,
      highIndependent,
    }
  }
  if (highCurious && !highSocial) {
    return {
      title: 'Quiet Stargazer',
      badge: 'Curious · Thoughtful',
      styleHint: 'Observes scenery closely and speaks in gentle, wondering lines.',
      dominantAxis,
      highEnergy,
      highSocial,
      highCurious,
      highIndependent,
    }
  }
  if (highIndependent && !highEnergy) {
    return {
      title: 'Cozy Philosopher',
      badge: 'Calm · Self-directed',
      styleHint: 'Keeps a composed, unhurried tone and appreciates quiet company.',
      dominantAxis,
      highEnergy,
      highSocial,
      highCurious,
      highIndependent,
    }
  }
  if (highSocial && !highEnergy) {
    return {
      title: 'Warm Confidant',
      badge: 'Gentle · Friendly',
      styleHint: 'Soft, reassuring, and attentive to how friends are feeling.',
      dominantAxis,
      highEnergy,
      highSocial,
      highCurious,
      highIndependent,
    }
  }
  if (highEnergy && highCurious) {
    return {
      title: 'Meadow Explorer',
      badge: 'Energetic · Adventurous',
      styleHint: 'Spots every new detail first and turns any visit into an adventure.',
      dominantAxis,
      highEnergy,
      highSocial,
      highCurious,
      highIndependent,
    }
  }
  return {
    title: 'Soft Cloud Companion',
    badge: 'Balanced · Sweet',
    styleHint: 'Easygoing and adaptable, matching the mood of the moment.',
    dominantAxis,
    highEnergy,
    highSocial,
    highCurious,
    highIndependent,
  }
}

export type GalgameSpeaker = 'pet' | 'friend' | 'narrator'
export type GalgameMood = 'Warm' | 'Shy' | 'Excited' | 'Playful' | 'Curious' | 'Touched'

export interface GalgameLine {
  speaker: GalgameSpeaker
  speakerName: string
  mood: GalgameMood
  text: string
}

export type ParkPhase = 'idle' | 'declined' | 'ready' | 'playing' | 'completed'

export function buildArrivalDialogue(
  pet: PetCustom,
  friend: ParkFriendProfile,
  scene: ParkSceneInfo,
  bond: number,
): GalgameLine[] {
  const arch = derivePersonalityArchetype(pet.traits)
  const petName = pet.name || 'Momo'

  const petGreeting = arch.highEnergy
    ? `Whoa, ${friend.name}! Look at ${scene.sceneDetail} — my paws are already bouncing!`
    : arch.highCurious
      ? `Hey ${friend.name}... I couldn't stop staring at ${scene.sceneDetail}. Shall we explore together?`
      : arch.highIndependent
        ? `Afternoon, ${friend.name}. The light by ${scene.sceneDetail} is peaceful today. Mind if I stay a bit?`
        : arch.highSocial
          ? `Hi ${friend.name}! I'm so glad we met here by ${scene.sceneDetail}. How has your day been?`
          : `Hi ${friend.name}... ${scene.label} feels extra cozy today.`

  const friendReply = bond >= 60
    ? friend.name === 'Luna'
      ? `Oh, ${petName}! I kept a sunny spot just for you. Seeing you always makes my ears perk up.`
      : friend.name === 'Milo'
        ? `${petName}, my favorite partner-in-play! You're right on time — let's make today legendary!`
        : `Welcome back, ${petName}. Everything feels warmer when you visit ${scene.label}.`
    : friend.name === 'Luna'
      ? `Oh... hello, ${petName}. The breeze here is nice, isn't it?`
      : friend.name === 'Milo'
        ? `Hey ${petName}! Ready to kick off something fun in ${scene.label}?`
        : `Hello, ${petName}. I was just admiring ${scene.sceneDetail}.`

  return [
    {
      speaker: 'pet',
      speakerName: petName,
      mood: arch.highEnergy ? 'Excited' : arch.highCurious ? 'Curious' : 'Warm',
      text: petGreeting,
    },
    {
      speaker: 'friend',
      speakerName: friend.name,
      mood: friend.name === 'Luna' && bond < 60 ? 'Shy' : friend.name === 'Milo' ? 'Playful' : 'Warm',
      text: friendReply,
    },
  ]
}

export function buildRefusalDialogue(pet: PetCustom, friend: ParkFriendProfile): GalgameLine[] {
  const arch = derivePersonalityArchetype(pet.traits)
  const petName = pet.name || 'Momo'

  const petReaction = arch.highSocial
    ? `That's totally okay, ${friend.name}! We can go as slow as you like.`
    : arch.highEnergy
      ? `Oops, did I bounce too fast? Sorry! I've got a yummy snack if that helps!`
      : `No rush at all, ${friend.name}. I'll just sit quietly right here beside you.`

  return [
    {
      speaker: 'friend',
      speakerName: friend.name,
      mood: 'Shy',
      text: "I'm a little shy right now. Could we take it slow?",
    },
    {
      speaker: 'pet',
      speakerName: petName,
      mood: 'Warm',
      text: petReaction,
    },
  ]
}

export function buildTreatAcceptedDialogue(pet: PetCustom, friend: ParkFriendProfile): GalgameLine[] {
  const petName = pet.name || 'Momo'
  return [
    {
      speaker: 'pet',
      speakerName: petName,
      mood: 'Warm',
      text: `Here — I saved a honey-oat biscuit just for you, ${friend.name}!`,
    },
    {
      speaker: 'friend',
      speakerName: friend.name,
      mood: 'Touched',
      text: `Mmm, thank you, ${petName}! My paws feel much braver now. What should we play together?`,
    },
  ]
}

export function buildReadyDialogue(pet: PetCustom, friend: ParkFriendProfile): GalgameLine[] {
  const arch = derivePersonalityArchetype(pet.traits)
  const petName = pet.name || 'Momo'
  return [
    {
      speaker: 'friend',
      speakerName: friend.name,
      mood: 'Playful',
      text: `I'd love to play, ${petName}! Pick an activity and I'll follow your lead.`,
    },
    {
      speaker: 'pet',
      speakerName: petName,
      mood: arch.highEnergy ? 'Excited' : 'Curious',
      text: arch.highEnergy
        ? `Yes!! Let's pick something super fun right now!`
        : arch.highIndependent
          ? `Good choice. Pick whichever pace feels right and we'll enjoy it.`
          : `Yay! What shall we do together first?`,
    },
  ]
}

export function buildPlayingDialogue(
  pet: PetCustom,
  friend: ParkFriendProfile,
  activity: ParkActivity,
  scene: ParkSceneInfo,
): GalgameLine[] {
  const arch = derivePersonalityArchetype(pet.traits)
  const petName = pet.name || 'Momo'

  const byActivity: Record<ParkActivityId, [string, string]> = {
    ball: [
      arch.highEnergy
        ? `Incoming pass, ${friend.name}! Watch this super-boing bounce!`
        : `Gentle toss to you, ${friend.name} — nice catch!`,
      `Haha, got it! Here it comes right back to you, ${petName}!`,
    ],
    bubbles: [
      arch.highCurious
        ? `Look! That giant bubble reflected ${scene.sceneDetail} in rainbow colors!`
        : `Pop! Pop! I almost caught two bubbles on my nose!`,
      `Wait for me, ${petName} — the wind is carrying them right over our heads!`,
    ],
    feather: [
      arch.highEnergy
        ? `Whoa, it swooped left! Jump with me, ${friend.name}!`
        : `So soft... it floats like a tiny cloud between us.`,
      `Your little hops are so fast, ${petName}! Let's catch it together!`,
    ],
    yarn: [
      arch.highIndependent
        ? `Steady roll... right down the center. Very neat.`
        : `Careful, ${friend.name}, don't tangle your paws in the soft loop!`,
      `Oops, it tickled my toes! Rolling it right back!`,
    ],
    duet: [
      arch.highSocial
        ? `La-la-la~ Singing with you in ${scene.label} makes my heart feel light!`
        : `Hum-hum~ Our voices blend really nicely with the breeze.`,
      `That harmony was so sweet, ${petName}. Let's remember this tune forever.`,
    ],
  }

  const [petLine, friendLine] = byActivity[activity.id]
  return [
    { speaker: 'pet', speakerName: petName, mood: 'Playful', text: petLine },
    { speaker: 'friend', speakerName: friend.name, mood: 'Excited', text: friendLine },
  ]
}

export function buildCompletionDialogue(
  pet: PetCustom,
  friend: ParkFriendProfile,
  activity: ParkActivity,
  newBond: number,
): GalgameLine[] {
  const arch = derivePersonalityArchetype(pet.traits)
  const petName = pet.name || 'Momo'
  return [
    {
      speaker: 'friend',
      speakerName: friend.name,
      mood: 'Touched',
      text: `That ${activity.label.toLowerCase()} session was wonderful, ${petName}! I feel even closer to you now (Bond ${newBond}%).`,
    },
    {
      speaker: 'pet',
      speakerName: petName,
      mood: 'Warm',
      text: arch.highSocial
        ? `Let's definitely write this down in our diary so we never forget today!`
        : arch.highIndependent
          ? `A genuinely good afternoon. Worth tucking into the memory book.`
          : `My paws are happy and tired... Want to save this moment to our diary?`,
    },
  ]
}
