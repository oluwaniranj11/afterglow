import type { AestheticMode } from "@/types/recap";

export type StudioTrackId =
  | "best-part-soul"
  | "golden-acoustic"
  | "midnight-honesty"
  | "summer-afropop"
  | "cinema-nocturne"
  | "sunday-warmth";

export interface StudioSoundtrack {
  id: StudioTrackId;
  title: string;
  vibeTag: string;
  inspiredBy: string;
  bpm: number;
  mood: AestheticMode;
  description: string;
  chords: number[][];
  bassNotes: number[];
  hasGroove: boolean;
  filterHz: number;
}

export interface CuratedSongRecommendation {
  title: string;
  artist: string;
  mood: AestheticMode;
  vibeNote: string;
  bpmLabel: string;
}

export const STUDIO_SOUNDTRACKS: StudioSoundtrack[] = [
  {
    id: "best-part-soul",
    title: "Best Part of You (Afro-Soul Groove)",
    vibeTag: "Romantic · Warm · Intimate",
    inspiredBy: "Savy Henry — The Best Part vibe",
    bpm: 100,
    mood: "scrapbook",
    description:
      "Warm Rhodes chords, gentle bassline, and a soft 100 BPM Afro-soul groove built for tender memories and close conversations.",
    chords: [
      [261.63, 329.63, 392.0, 493.88], // Cmaj7
      [220.0, 261.63, 329.63, 392.0],  // Am7
      [174.61, 220.0, 261.63, 329.63], // Fmaj7
      [196.0, 246.94, 293.66, 392.0],  // G6
    ],
    bassNotes: [130.81, 110.0, 87.31, 98.0],
    hasGroove: true,
    filterHz: 1550,
  },
  {
    id: "golden-acoustic",
    title: "Sunlit Promises (Acoustic Soul)",
    vibeTag: "Heartfelt · Cozy · Nostalgic",
    inspiredBy: "Johnny Drille & DOTTi The Deity vibe",
    bpm: 94,
    mood: "scrapbook",
    description:
      "Soft sunlit plucks and warm harmonic swells for friendship highlights, shared laughter, and family keepsakes.",
    chords: [
      [293.66, 369.99, 440.0, 554.37], // Dmaj7
      [246.94, 293.66, 369.99, 440.0], // Bm7
      [196.0, 246.94, 293.66, 369.99], // Gmaj7
      [220.0, 277.18, 329.63, 440.0],  // A6
    ],
    bassNotes: [146.83, 123.47, 98.0, 110.0],
    hasGroove: true,
    filterHz: 1400,
  },
  {
    id: "midnight-honesty",
    title: "After Hours Velvet (Midnight R&B)",
    vibeTag: "Soulful · Deep · Emotional",
    inspiredBy: "Lloyiso & Dwin, The Stoic vibe",
    bpm: 82,
    mood: "cinema",
    description:
      "Lush, unhurried minor-ninth chords and deep sub-bass for late-night breakthroughs and honest conversations.",
    chords: [
      [220.0, 261.63, 329.63, 493.88], // Am9
      [174.61, 220.0, 261.63, 392.0],  // Fmaj9
      [196.0, 246.94, 293.66, 440.0],  // G6/9
      [164.81, 196.0, 246.94, 329.63], // Em7
    ],
    bassNotes: [110.0, 87.31, 98.0, 82.41],
    hasGroove: true,
    filterHz: 1050,
  },
  {
    id: "summer-afropop",
    title: "Golden Velocity (Uplifting Pulse)",
    vibeTag: "Bright · Celebratory · Alive",
    inspiredBy: "Chike & upbeat Afro-fusion vibe",
    bpm: 112,
    mood: "kinetic",
    description:
      "Crisp rhythmic bounce and bright chord stabs for trips, celebrations, wins, and high-energy milestones.",
    chords: [
      [261.63, 329.63, 392.0, 440.0],  // C6
      [196.0, 246.94, 293.66, 392.0],  // G
      [220.0, 261.63, 329.63, 392.0],  // Am7
      [174.61, 220.0, 261.63, 349.23], // F
    ],
    bassNotes: [130.81, 98.0, 110.0, 87.31],
    hasGroove: true,
    filterHz: 2100,
  },
  {
    id: "cinema-nocturne",
    title: "December Credits (Film Keys)",
    vibeTag: "Filmic · Reflective · Poetic",
    inspiredBy: "Indie Cinema & Documentary Score",
    bpm: 74,
    mood: "cinema",
    description:
      "Spacious felt-piano voicings and gentle atmospheric pads for closing chapters and reflective montages.",
    chords: [
      [196.0, 246.94, 293.66, 369.99],
      [164.81, 196.0, 246.94, 293.66],
      [146.83, 196.0, 220.0, 293.66],
      [130.81, 164.81, 196.0, 246.94],
    ],
    bassNotes: [98.0, 82.41, 73.42, 65.41],
    hasGroove: false,
    filterHz: 920,
  },
  {
    id: "sunday-warmth",
    title: "Sunday Morning Keepsake (Lo-Fi Soul)",
    vibeTag: "Gentle · Soft · Nostalgic",
    inspiredBy: "Pink Sweat$ acoustic warmth vibe",
    bpm: 86,
    mood: "scrapbook",
    description:
      "Unrushed Rhodes progressions with vinyl-warm softness for quiet mornings and everyday favorites.",
    chords: [
      [233.08, 293.66, 349.23, 440.0], // Bbmaj7
      [196.0, 233.08, 293.66, 349.23], // Gm7
      [174.61, 220.0, 261.63, 329.63], // Fmaj7
      [261.63, 311.13, 392.0, 466.16], // Cm7
    ],
    bassNotes: [116.54, 98.0, 87.31, 130.81],
    hasGroove: false,
    filterHz: 1180,
  },
];

export const CURATED_SONG_SUGGESTIONS: CuratedSongRecommendation[] = [
  {
    title: "The Best Part (Best Part of You)",
    artist: "Savy Henry",
    mood: "scrapbook",
    vibeNote: "Warm, tender Afro-soul centerpiece for love & close-circle recaps",
    bpmLabel: "100 BPM · Afro-Soul",
  },
  {
    title: "LOML",
    artist: "Savy Henry",
    mood: "scrapbook",
    vibeNote: "Intimate, melodic appreciation for someone who anchored your year",
    bpmLabel: "96 BPM · Soul / R&B",
  },
  {
    title: "Now & Always",
    artist: "Savy Henry",
    mood: "scrapbook",
    vibeNote: "Soft romantic keepsake energy for milestones & quiet photos",
    bpmLabel: "92 BPM · Afro-Soul",
  },
  {
    title: "How Are You (My Friend)",
    artist: "Johnny Drille",
    mood: "scrapbook",
    vibeNote: "Heartfelt gratitude for the friends who checked in all year",
    bpmLabel: "95 BPM · Acoustic Folk-Soul",
  },
  {
    title: "Forever Sweet",
    artist: "DOTTi The Deity",
    mood: "scrapbook",
    vibeNote: "Sunlit, joyful nostalgia with gentle Yoruba-soul warmth",
    bpmLabel: "98 BPM · Afro-Soul",
  },
  {
    title: "Are You the One?",
    artist: "Dwin, The Stoic",
    mood: "cinema",
    vibeNote: "Poetic, stripped-back intimacy for late-night photo frames",
    bpmLabel: "84 BPM · Indie Soul",
  },
  {
    title: "Roju",
    artist: "Chike",
    mood: "kinetic",
    vibeNote: "Rich, celebratory warmth when the year opens into full joy",
    bpmLabel: "106 BPM · Afro-Pop Soul",
  },
  {
    title: "Speak",
    artist: "Lloyiso",
    mood: "cinema",
    vibeNote: "Deep, cinematic vocal emotion for turning-point chapters",
    bpmLabel: "80 BPM · Soul Ballad",
  },
  {
    title: "At My Worst",
    artist: "Pink Sweat$",
    mood: "scrapbook",
    vibeNote: "Cozy, minimal R&B reassurance for honest everyday moments",
    bpmLabel: "92 BPM · Acoustic R&B",
  },
  {
    title: "Finding Efe",
    artist: "Johnny Drille",
    mood: "kinetic",
    vibeNote: "Uplifting acoustic story arc for travel and bright memories",
    bpmLabel: "108 BPM · Afro-Folk",
  },
];

export function pickDefaultTrackForMood(mood: AestheticMode): StudioTrackId {
  if (mood === "scrapbook") return "best-part-soul";
  if (mood === "kinetic") return "summer-afropop";
  return "midnight-honesty";
}

export function getTrackById(id: StudioTrackId): StudioSoundtrack {
  return (
    STUDIO_SOUNDTRACKS.find((t) => t.id === id) || STUDIO_SOUNDTRACKS[0]
  );
}
