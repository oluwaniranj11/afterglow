export type TierPlan = "free" | "pro" | "admin";

export type ChatPlatform = "whatsapp" | "instagram" | "facebook" | "messages";

export type AestheticMode = "scrapbook" | "kinetic" | "cinema";

export type MediaOrientation = "portrait" | "landscape" | "square";

export type ReelOrientation = "portrait" | "landscape";

export interface MoodBlend {
  scrapbook: number;
  kinetic: number;
  cinema: number;
}

export interface TierLimits {
  plan: TierPlan;
  label: string;
  maxZipBytes: number;
  maxVideoDurationSec: number;
  maxVideoBytes: number;
  maxImageBytes: number;
  maxTotalItems: number;
  maxZipEntries: number;
  exportResolution: { width: number; height: number; label: string };
  exportLandscapeResolution: { width: number; height: number; label: string };
  watermark: boolean;
}

export const TIER_LIMITS: Record<TierPlan, TierLimits> = {
  free: {
    plan: "free",
    label: "Free Studio",
    maxZipBytes: 100 * 1024 * 1024, // 100 MB max zip
    maxVideoDurationSec: 120, // 2 minutes max
    maxVideoBytes: 50 * 1024 * 1024, // 50 MB max
    maxImageBytes: 15 * 1024 * 1024, // 15 MB max
    maxTotalItems: 40,
    maxZipEntries: 400,
    exportResolution: { width: 720, height: 1280, label: "720p Portrait (9:16)" },
    exportLandscapeResolution: { width: 1280, height: 720, label: "720p Landscape (16:9)" },
    watermark: true,
  },
  pro: {
    plan: "pro",
    label: "Season Pass (Pro)",
    maxZipBytes: 500 * 1024 * 1024, // 500 MB max zip
    maxVideoDurationSec: 600, // 10 minutes max
    maxVideoBytes: 500 * 1024 * 1024, // 500 MB max
    maxImageBytes: 50 * 1024 * 1024, // 50 MB max
    maxTotalItems: 250,
    maxZipEntries: 2500,
    exportResolution: { width: 1080, height: 1920, label: "1080p Portrait (9:16)" },
    exportLandscapeResolution: { width: 1920, height: 1080, label: "1080p Landscape (16:9)" },
    watermark: false,
  },
  admin: {
    plan: "admin",
    label: "Admin (Unlimited)",
    maxZipBytes: Number.POSITIVE_INFINITY,
    maxVideoDurationSec: Number.POSITIVE_INFINITY,
    maxVideoBytes: Number.POSITIVE_INFINITY,
    maxImageBytes: Number.POSITIVE_INFINITY,
    maxTotalItems: Number.POSITIVE_INFINITY,
    maxZipEntries: 10_000,
    exportResolution: { width: 1080, height: 1920, label: "1080p Portrait Master" },
    exportLandscapeResolution: { width: 1920, height: 1080, label: "1080p Landscape Master" },
    watermark: false,
  },
};

export interface ParsedMessage {
  id: string;
  timestamp: number;
  sender: string;
  text: string;
  platform: ChatPlatform;
  sentiment: {
    warmth: number;
    energy: number;
    depth: number;
  };
}

export interface ChatSourceSummary {
  id: string;
  name: string;
  platform: ChatPlatform;
  messageCount: number;
  participants: string[];
  dateRangeLabel: string;
}

export interface MediaAsset {
  id: string;
  kind: "image" | "video";
  name: string;
  mimeType: string;
  sizeBytes: number;
  width: number;
  height: number;
  orientation: MediaOrientation;
  durationSec?: number;
  url: string;
  thumbnailUrl?: string;
  dominantColor: string;
  palette: string[];
  timestamp: number;
  moodTag: AestheticMode;
  trimStartSec?: number;
  trimEndSec?: number;
  exceedsFreeTier?: boolean;
}

export interface ChapterQuote {
  text: string;
  author: string;
  platform: ChatPlatform;
  dateLabel: string;
  timeLabel?: string;
}

export interface ConversationLine {
  sender: string;
  text: string;
  timeLabel: string;
}

export interface ChapterSlide {
  id: string;
  index: number;
  eyebrow: string;
  dateLabel?: string;
  title: string;
  narrative: string;
  highlights?: string[];
  quote?: ChapterQuote;
  exchanges?: ConversationLine[];
  dominantMode: AestheticMode;
  blendWeights: MoodBlend;
  accentColor: string;
  bgColor: string;
  inkColor: string;
  mediaIds: string[];
  transitionEffect: "paper-fold" | "kinetic-whip" | "film-dissolve";
  durationSec: number;
}

export interface YearStats {
  totalMessages: number;
  totalMedia: number;
  totalVideos: number;
  totalImages: number;
  activeDays: number;
  peakMonth: string;
  peakHourLabel: string;
  topSenders: Array<{ name: string; count: number }>;
  topWords: Array<{ word: string; count: number }>;
  topEmojis: Array<{ emoji: string; count: number }>;
  longestStreakDays: number;
  platformsUsed: ChatPlatform[];
}

export interface YearAnalysis {
  id: string;
  year: number;
  headline: string;
  subheadline: string;
  archetype: string;
  archetypeSummary: string;
  overallBlend: MoodBlend;
  dominantMood: AestheticMode;
  stats: YearStats;
  chapters: ChapterSlide[];
  palette: string[];
  generatedAt: number;
}
