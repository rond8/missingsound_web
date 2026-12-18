// Curated map directory: busking spots and recording/rehearsal studios.
// Coordinates are approximate — pins are shown as community-listed places.
// Add or edit entries here; the Map page picks them up automatically.

export const BUSKING_SPOTS = [
  {
    id: 'busking-rizal-park',
    kind: 'busking',
    name: 'Rizal Park (Luneta)',
    area: 'Ermita, Manila',
    lat: 14.5831,
    lng: 120.9794,
    description: 'Open lawns and heavy foot traffic near the monuments — a classic weekend busking pitch.',
    tags: ['outdoor', 'tourists', 'weekends', 'acoustic'],
    hours: 'Best: late afternoon to evening'
  },
  {
    id: 'busking-bgc-high-street',
    kind: 'busking',
    name: 'Bonifacio High Street Amphitheater',
    area: 'BGC, Taguig',
    lat: 14.5534,
    lng: 121.0497,
    description: 'Wide walkable strip with steady crowds and good acoustics around the amphitheater steps.',
    tags: ['outdoor', 'crowds', 'pop', 'acoustic'],
    hours: 'Best: afternoons and weekends'
  },
  {
    id: 'busking-ayala-triangle',
    kind: 'busking',
    name: 'Ayala Triangle Gardens',
    area: 'Makati City',
    lat: 14.5574,
    lng: 121.0238,
    description: 'Shaded park paths in the middle of the business district. Popular lunchtime spot.',
    tags: ['outdoor', 'office crowd', 'lunchtime', 'acoustic'],
    hours: 'Best: lunch break and early evening'
  },
  {
    id: 'busking-moa-seaside',
    kind: 'busking',
    name: 'MOA Seaside Boulevard',
    area: 'Pasay City',
    lat: 14.5352,
    lng: 120.9822,
    description: 'Sunset-facing baywalk beside Mall of Asia with big weekend crowds.',
    tags: ['outdoor', 'sunset', 'tourists', 'weekends'],
    hours: 'Best: sunset to evening'
  },
  {
    id: 'busking-eastwood-city-walk',
    kind: 'busking',
    name: 'Eastwood City Walk',
    area: 'Libis, Quezon City',
    lat: 14.6096,
    lng: 121.0807,
    description: 'Open-air mall strip with restaurants and night crowds. Good for full-band sets.',
    tags: ['outdoor', 'mall', 'night', 'band-friendly'],
    hours: 'Best: evenings and weekends'
  },
  {
    id: 'busking-up-sunken-garden',
    kind: 'busking',
    name: 'UP Diliman Sunken Garden',
    area: 'Diliman, Quezon City',
    lat: 14.6538,
    lng: 121.0685,
    description: 'Campus green with a strong student crowd. Great for original sets and jam-style busking.',
    tags: ['outdoor', 'students', 'originals', 'weekends'],
    hours: 'Best: afternoons'
  },
  {
    id: 'busking-quezon-memorial',
    kind: 'busking',
    name: 'Quezon Memorial Circle',
    area: 'Quezon City',
    lat: 14.6514,
    lng: 121.0493,
    description: 'Large park loop with families, joggers and weekend vendors. Plenty of open space.',
    tags: ['outdoor', 'families', 'weekends', 'acoustic'],
    hours: 'Best: mornings and late afternoons'
  },
  {
    id: 'busking-greenbelt-park',
    kind: 'busking',
    name: 'Greenbelt 3 Park',
    area: 'Makati City',
    lat: 14.5536,
    lng: 121.0192,
    description: 'Quiet garden pocket between malls — better for low-volume acoustic sets.',
    tags: ['outdoor', 'chill', 'acoustic', 'mall'],
    hours: 'Best: afternoons'
  },
  {
    id: 'busking-venice-canal',
    kind: 'busking',
    name: 'Venice Grand Canal Mall',
    area: 'McKinley Hill, Taguig',
    lat: 14.5356,
    lng: 121.0475,
    description: 'Themed canalside walkway with evening crowds and a lively restaurant strip.',
    tags: ['outdoor', 'mall', 'night', 'tourists'],
    hours: 'Best: evenings'
  },
  {
    id: 'busking-intramuros',
    kind: 'busking',
    name: 'Intramuros Walls / Fort Santiago',
    area: 'Intramuros, Manila',
    lat: 14.5896,
    lng: 120.9755,
    description: 'Historic walls and plazas with tourist traffic — ideal for folk and heritage-style sets.',
    tags: ['outdoor', 'tourists', 'historic', 'folk'],
    hours: 'Best: mornings and late afternoons'
  },
  {
    id: 'busking-roxas-baywalk',
    kind: 'busking',
    name: 'Roxas Boulevard Baywalk',
    area: 'Manila',
    lat: 14.5764,
    lng: 120.9789,
    description: 'Long bayside promenade with sunset views and evening walkers.',
    tags: ['outdoor', 'sunset', 'walkers', 'acoustic'],
    hours: 'Best: sunset to night'
  },
  {
    id: 'busking-session-road',
    kind: 'busking',
    name: 'Session Road',
    area: 'Baguio City',
    lat: 16.409,
    lng: 120.5981,
    description: 'Baguio’s main street — cool weather, tourists and a strong acoustic-music culture.',
    tags: ['outdoor', 'tourists', 'cool weather', 'acoustic'],
    hours: 'Best: afternoons and weekends'
  },
  {
    id: 'busking-it-park',
    kind: 'busking',
    name: 'Cebu IT Park',
    area: 'Lahug, Cebu City',
    lat: 10.3295,
    lng: 123.9064,
    description: 'Busy open-air business park with night-shift crowds and weekend events.',
    tags: ['outdoor', 'night crowd', 'pop', 'band-friendly'],
    hours: 'Best: evenings'
  },
  {
    id: 'busking-roxas-night-market',
    kind: 'busking',
    name: 'Roxas Night Market',
    area: 'Davao City',
    lat: 7.0731,
    lng: 125.6095,
    description: 'Street-food night market with dense foot traffic — high-energy busking territory.',
    tags: ['outdoor', 'night', 'street food', 'crowds'],
    hours: 'Best: evenings'
  }
]

export const STUDIOS = [
  {
    id: 'studio-sound-design',
    kind: 'studio',
    name: 'Sound Design Studios',
    area: 'Makati City',
    lat: 14.5568,
    lng: 121.0146,
    description: 'Recording, mixing and mastering rooms used by local bands and session players.',
    tags: ['recording', 'mixing', 'mastering'],
    hours: 'By appointment'
  },
  {
    id: 'studio-wombworks',
    kind: 'studio',
    name: 'Wombworks Records',
    area: 'Quezon City',
    lat: 14.6356,
    lng: 121.0436,
    description: 'Independent recording studio known for rock and alternative releases.',
    tags: ['recording', 'band-friendly', 'rock'],
    hours: 'By appointment'
  },
  {
    id: 'studio-point-bee',
    kind: 'studio',
    name: 'Point Bee Multimedia',
    area: 'Quezon City',
    lat: 14.6437,
    lng: 121.0375,
    description: 'Recording, mixing and production house for artists and commercial work.',
    tags: ['recording', 'production', 'mixing'],
    hours: 'By appointment'
  },
  {
    id: 'studio-z',
    kind: 'studio',
    name: 'Studio Z',
    area: 'Manila',
    lat: 14.5912,
    lng: 120.9823,
    description: 'Compact tracking room for vocals and small ensembles in the city center.',
    tags: ['vocal booth', 'tracking', 'small ensemble'],
    hours: 'By appointment'
  },
  {
    id: 'studio-sonic-state',
    kind: 'studio',
    name: 'Sonic State Audio',
    area: 'Pasig City',
    lat: 14.5741,
    lng: 121.0853,
    description: 'Rehearsal and recording space with backline available for full bands.',
    tags: ['rehearsal', 'recording', 'backline'],
    hours: 'Daily, by booking'
  },
  {
    id: 'studio-hit-productions',
    kind: 'studio',
    name: 'Hit Productions',
    area: 'Makati City',
    lat: 14.5562,
    lng: 121.0183,
    description: 'Long-running audio production studio for music, voice and jingle sessions.',
    tags: ['recording', 'voiceover', 'production'],
    hours: 'By appointment'
  },
  {
    id: 'studio-tower-of-doom',
    kind: 'studio',
    name: 'Tower of Doom Studios',
    area: 'Manila',
    lat: 14.5986,
    lng: 120.9842,
    description: 'Underground-friendly room for loud bands, tracking and practice sessions.',
    tags: ['recording', 'rehearsal', 'metal', 'punk'],
    hours: 'By booking'
  },
  {
    id: 'studio-backroom',
    kind: 'studio',
    name: 'Backroom Studios',
    area: 'Quezon City',
    lat: 14.6332,
    lng: 121.0361,
    description: 'Affordable hourly rehearsal rooms plus a small recording setup.',
    tags: ['rehearsal', 'hourly', 'recording'],
    hours: 'Daily, by booking'
  },
  {
    id: 'studio-music-source',
    kind: 'studio',
    name: 'The Music Source',
    area: 'Mandaluyong City',
    lat: 14.5798,
    lng: 121.0422,
    description: 'Music school and studio with lesson rooms, rehearsal space and recording.',
    tags: ['lessons', 'rehearsal', 'recording'],
    hours: 'Daily'
  },
  {
    id: 'studio-kodama',
    kind: 'studio',
    name: 'Kodama Studio',
    area: 'BGC, Taguig',
    lat: 14.5507,
    lng: 121.0504,
    description: 'Modern production room for beats, vocals and podcast sessions.',
    tags: ['production', 'vocal booth', 'podcast'],
    hours: 'By appointment'
  },
  {
    id: 'studio-basin-street',
    kind: 'studio',
    name: 'Basin Street Recording',
    area: 'Pasay City',
    lat: 14.5371,
    lng: 121.0004,
    description: 'Jazz-friendly recording and rehearsal space near the bay.',
    tags: ['recording', 'jazz', 'rehearsal'],
    hours: 'By appointment'
  },
  {
    id: 'studio-cebu-recording',
    kind: 'studio',
    name: 'Cebu Recording Studio',
    area: 'Cebu City',
    lat: 10.3114,
    lng: 123.8917,
    description: 'Recording and mixing services for Visayas-based artists and bands.',
    tags: ['recording', 'mixing', 'Visayas'],
    hours: 'By appointment'
  },
  {
    id: 'studio-baguio-recording',
    kind: 'studio',
    name: 'Baguio Recording Studio',
    area: 'Baguio City',
    lat: 16.4084,
    lng: 120.5996,
    description: 'Mountain-city studio for acoustic, folk and indie sessions.',
    tags: ['recording', 'acoustic', 'indie'],
    hours: 'By appointment'
  },
  {
    id: 'studio-davao-sound',
    kind: 'studio',
    name: 'Davao Sound Lab',
    area: 'Davao City',
    lat: 7.0802,
    lng: 125.6131,
    description: 'Recording, rehearsal and production space for Mindanao artists.',
    tags: ['recording', 'rehearsal', 'production'],
    hours: 'By appointment'
  }
]

export const MAP_PLACES = [...BUSKING_SPOTS, ...STUDIOS]

export const PLACE_KIND_LABELS = {
  busking: 'Busking spot',
  studio: 'Studio'
}

export const PLACE_KIND_ICONS = {
  busking: '🎤',
  studio: '🎙️'
}
