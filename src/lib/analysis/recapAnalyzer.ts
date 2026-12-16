import { sanitizeText } from "@/lib/security";
import type {
  AestheticMode,
  ChapterQuote,
  ChapterSlide,
  ConversationLine,
  MediaAsset,
  MoodBlend,
  ParsedMessage,
  YearAnalysis,
} from "@/types/recap";

const STOPWORDS = new Set([
  "the", "and", "that", "have", "for", "not", "with", "you", "this", "but",
  "his", "from", "they", "say", "her", "she", "will", "one", "all", "would",
  "there", "their", "what", "out", "about", "who", "get", "which", "when",
  "make", "can", "like", "time", "just", "know", "take", "into", "year",
  "your", "good", "some", "could", "them", "see", "other", "than", "then",
  "now", "look", "only", "come", "its", "over", "think", "also", "back",
  "after", "use", "two", "how", "our", "work", "first", "well", "way",
  "even", "new", "want", "because", "any", "these", "give", "day", "most",
  "are", "was", "were", "been", "being", "has", "had", "did", "does", "dont",
  "don't", "i'm", "it's", "that's", "yeah", "okay", "lol", "haha", "lmao",
  "bro", "hey", "yes", "really", "very", "much", "more", "here", "still", "got",
  "shey", "abi", "sha", "dey", "wetin", "wahala", "omo", "nah", "hmm", "ohh",
  // Export & system noise that must never appear in stories
  "file", "attached", "omitted", "image", "video", "audio", "sticker", "media",
  "call", "missed", "voice", "deleted", "message", "messages", "null", "edited",
  "forwarded", "img", "vid", "ptt", "stk", "jpg", "jpeg", "png", "mp4", "opus",
  "webp", "http", "https", "www", "com", "gif", "document", "contact", "waiting",
]);

const MODE_PALETTES: Record<
  AestheticMode,
  { bg: string; ink: string; accent: string; transition: ChapterSlide["transitionEffect"] }
> = {
  scrapbook: {
    bg: "#F4EFE6",
    ink: "#1E1B18",
    accent: "#B85D3B",
    transition: "paper-fold",
  },
  kinetic: {
    bg: "#111215",
    ink: "#F7F6F2",
    accent: "#E8FF47",
    transition: "kinetic-whip",
  },
  cinema: {
    bg: "#0B0C10",
    ink: "#EAE6DF",
    accent: "#C99A5B",
    transition: "film-dissolve",
  },
};

function computeBlend(warmth: number, energy: number, depth: number): MoodBlend {
  const total = Math.max(0.01, warmth + energy + depth);
  const s = Math.round((warmth / total) * 100);
  const k = Math.round((energy / total) * 100);
  const c = Math.max(0, 100 - s - k);
  return { scrapbook: s, kinetic: k, cinema: c };
}

function dominantFromBlend(blend: MoodBlend): AestheticMode {
  if (blend.kinetic >= blend.scrapbook && blend.kinetic >= blend.cinema) return "kinetic";
  if (blend.cinema >= blend.scrapbook && blend.cinema >= blend.kinetic) return "cinema";
  return "scrapbook";
}

function formatHourLabel(hour: number): string {
  const h = ((hour % 24) + 24) % 24;
  const suffix = h >= 12 ? "PM" : "AM";
  const hr12 = h % 12 === 0 ? 12 : h % 12;
  return `${hr12}:00 ${suffix}`;
}

function formatTimeOfDay(ts: number): string {
  const d = new Date(ts);
  const h = d.getHours();
  if (h >= 5 && h < 12) return "Morning";
  if (h >= 12 && h < 17) return "Afternoon";
  if (h >= 17 && h < 21) return "Evening";
  return "Late Night";
}

function formatDateBadge(ts: number): string {
  return new Date(ts).toLocaleDateString("en-US", {
    month: "long",
    day: "numeric",
  });
}

function formatClock(ts: number): string {
  return new Date(ts).toLocaleTimeString("en-US", {
    hour: "numeric",
    minute: "2-digit",
  });
}

function isMeaningfulHumanMessage(m: ParsedMessage): boolean {
  const clean = m.text.trim();
  if (clean.length < 12) return false;
  if (/^https?:\/\//i.test(clean)) return false;
  if (/\b(file attached|media omitted|missed voice call|missed video call)\b/i.test(clean)) {
    return false;
  }
  return true;
}

interface ConversationCluster {
  messages: ParsedMessage[];
  startTs: number;
  endTs: number;
  warmthScore: number;
  energyScore: number;
  depthScore: number;
  isLateNight: boolean;
  dateLabel: string;
  timeOfDayLabel: string;
}

function clusterConversations(messages: ParsedMessage[]): ConversationCluster[] {
  const meaningful = messages.filter(isMeaningfulHumanMessage);
  if (meaningful.length === 0) return [];

  const clusters: ConversationCluster[] = [];
  let current: ParsedMessage[] = [meaningful[0]];

  const flush = (batch: ParsedMessage[]) => {
    if (batch.length === 0) return;
    const startTs = batch[0].timestamp;
    const endTs = batch[batch.length - 1].timestamp;
    const uniqueSpeakers = new Set(batch.map((b) => b.sender)).size;
    const lengthBonus = Math.min(2.5, batch.length * 0.28) + (uniqueSpeakers > 1 ? 0.6 : 0);

    const warmth = batch.reduce((a, b) => a + b.sentiment.warmth, 0) / batch.length + lengthBonus * 0.35;
    const energy = batch.reduce((a, b) => a + b.sentiment.energy, 0) / batch.length + lengthBonus * 0.35;
    const depth = batch.reduce((a, b) => a + b.sentiment.depth, 0) / batch.length + lengthBonus * 0.4;
    const hour = new Date(startTs).getHours();

    clusters.push({
      messages: batch,
      startTs,
      endTs,
      warmthScore: warmth,
      energyScore: energy,
      depthScore: depth,
      isLateNight: hour >= 22 || hour <= 4,
      dateLabel: formatDateBadge(startTs),
      timeOfDayLabel: formatTimeOfDay(startTs),
    });
  };

  for (let i = 1; i < meaningful.length; i++) {
    const prev = meaningful[i - 1];
    const curr = meaningful[i];
    // Same conversation if within 45 minutes
    if (curr.timestamp - prev.timestamp <= 45 * 60_000 && current.length < 18) {
      current.push(curr);
    } else {
      flush(current);
      current = [curr];
    }
  }
  flush(current);
  return clusters;
}

function extractExchangeLines(cluster: ConversationCluster | undefined): ConversationLine[] {
  if (!cluster) return [];
  const candidates = cluster.messages.filter((m) => m.text.length >= 10 && m.text.length <= 180);
  const picked = (candidates.length >= 2 ? candidates : cluster.messages).slice(0, 3);
  return picked.map((m) => ({
    sender: m.sender,
    text: m.text,
    timeLabel: formatClock(m.timestamp),
  }));
}

function pickBestQuote(
  pool: ParsedMessage[],
  preference: "warmth" | "energy" | "depth"
): ChapterQuote | undefined {
  const candidates = pool
    .filter((m) => isMeaningfulHumanMessage(m) && m.text.length <= 210)
    .sort((a, b) => b.sentiment[preference] - a.sentiment[preference]);

  const top = candidates[0];
  if (!top) return undefined;

  return {
    text: top.text,
    author: top.sender,
    platform: top.platform,
    dateLabel: formatDateBadge(top.timestamp),
    timeLabel: formatClock(top.timestamp),
  };
}

function computeLongestStreak(dayKeys: string[]): number {
  if (dayKeys.length === 0) return 0;
  const sorted = Array.from(new Set(dayKeys)).sort();
  let best = 1;
  let current = 1;
  for (let i = 1; i < sorted.length; i++) {
    const prev = new Date(sorted[i - 1]).getTime();
    const curr = new Date(sorted[i]).getTime();
    const diffDays = Math.round((curr - prev) / 86400_000);
    if (diffDays === 1) {
      current++;
      best = Math.max(best, current);
    } else if (diffDays > 1) {
      current = 1;
    }
  }
  return best;
}

export function analyzeYearData(params: {
  messages: ParsedMessage[];
  media: MediaAsset[];
  userNote?: string;
  year?: number;
}): YearAnalysis {
  const { messages, media, year = 2026 } = params;
  const cleanNote = sanitizeText(params.userNote || "", 400);

  const monthCounts = new Array<number>(12).fill(0);
  const hourCounts = new Array<number>(24).fill(0);
  const senderCounts = new Map<string, number>();
  const wordCounts = new Map<string, number>();
  const emojiCounts = new Map<string, number>();
  const dayKeys: string[] = [];
  const platforms = new Set(messages.map((m) => m.platform));

  let totalWarmth = 0;
  let totalEnergy = 0;
  let totalDepth = 0;

  for (const m of messages) {
    const d = new Date(m.timestamp);
    monthCounts[d.getMonth()]++;
    hourCounts[d.getHours()]++;
    dayKeys.push(d.toISOString().slice(0, 10));

    senderCounts.set(m.sender, (senderCounts.get(m.sender) || 0) + 1);
    totalWarmth += m.sentiment.warmth;
    totalEnergy += m.sentiment.energy;
    totalDepth += m.sentiment.depth;

    if (isMeaningfulHumanMessage(m)) {
      const words = m.text.toLowerCase().match(/[a-z]{4,}/g) || [];
      for (const w of words) {
        if (!STOPWORDS.has(w)) {
          wordCounts.set(w, (wordCounts.get(w) || 0) + 1);
        }
      }
    }

    const emojis = m.text.match(/\p{Extended_Pictographic}/gu) || [];
    for (const em of emojis) {
      emojiCounts.set(em, (emojiCounts.get(em) || 0) + 1);
    }
  }

  for (const asset of media) {
    if (asset.moodTag === "scrapbook") totalWarmth += 0.9;
    if (asset.moodTag === "kinetic") totalEnergy += 0.9;
    if (asset.moodTag === "cinema") totalDepth += 0.9;
  }

  if (cleanNote) {
    const noteLower = cleanNote.toLowerCase();
    if (/calm|peace|family|home|memory|warm|love/.test(noteLower)) totalWarmth += 1.5;
    if (/fast|launch|travel|party|win|crazy|big/.test(noteLower)) totalEnergy += 1.5;
    if (/night|change|deep|film|quiet|reflect/.test(noteLower)) totalDepth += 1.5;
  }

  if (totalWarmth + totalEnergy + totalDepth < 0.5) {
    totalWarmth = 1.3;
    totalEnergy = 1.0;
    totalDepth = 1.1;
  }

  const overallBlend = computeBlend(totalWarmth, totalEnergy, totalDepth);
  const dominantMood = dominantFromBlend(overallBlend);

  const monthNames = [
    "January", "February", "March", "April", "May", "June",
    "July", "August", "September", "October", "November", "December",
  ];
  let peakMonthIdx = 0;
  for (let i = 1; i < 12; i++) {
    if (monthCounts[i] > monthCounts[peakMonthIdx]) peakMonthIdx = i;
  }
  const peakMonth = messages.length > 0 ? monthNames[peakMonthIdx] : "August";

  let peakHourIdx = 21;
  for (let i = 0; i < 24; i++) {
    if (hourCounts[i] > hourCounts[peakHourIdx]) peakHourIdx = i;
  }
  const peakHourLabel = messages.length > 0 ? formatHourLabel(peakHourIdx) : "10:00 PM";

  const topSenders = Array.from(senderCounts.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 4)
    .map(([name, count]) => ({ name, count }));

  const topWords = Array.from(wordCounts.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 6)
    .map(([word, count]) => ({ word, count }));

  const topEmojis = Array.from(emojiCounts.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([emoji, count]) => ({ emoji, count }));

  const activeDays = new Set(dayKeys).size || Math.max(media.length * 3, 12);
  const longestStreakDays = computeLongestStreak(dayKeys) || Math.min(activeDays, 9);

  // Mine standout conversation clusters across the year
  const clusters = clusterConversations(messages);
  const warmestCluster = [...clusters].sort((a, b) => b.warmthScore - a.warmthScore)[0];
  const liveliestCluster = [...clusters]
    .filter((c) => c !== warmestCluster)
    .sort((a, b) => b.energyScore - a.energyScore)[0] || warmestCluster;
  const lateNightCluster =
    [...clusters]
      .filter((c) => c.isLateNight && c !== warmestCluster && c !== liveliestCluster)
      .sort((a, b) => b.depthScore - a.depthScore)[0] ||
    [...clusters].sort((a, b) => b.depthScore - a.depthScore)[0];

  const topTopicWords = topWords.slice(0, 3).map((w) => w.word);
  const topicPhrase =
    topTopicWords.length >= 2
      ? `${topTopicWords[0]} and ${topTopicWords[1]}`
      : topTopicWords[0] || "the moments that mattered";

  const mainVoices =
    topSenders.length >= 2
      ? `${topSenders[0].name} and ${topSenders[1].name}`
      : topSenders[0]?.name || "your closest circle";

  let archetype = "The Golden-Hour Chronicler";
  let archetypeSummary = `Your ${year} unfolded in unhurried warmth—held together by ${mainVoices}, everyday check-ins around ${peakHourLabel}, and conversations that turned ordinary days into keepsakes.`;
  let headline = `${year}: Kept in Warm Light`;
  let humanSubheadline = `Tender conversations, sunlit memories, and late-night honesty`;

  if (dominantMood === "kinetic") {
    archetype = "The Momentum Keeper";
    archetypeSummary = `Your ${year} moved with unmistakable energy—peaking in ${peakMonth}, sparked by plans around ${topicPhrase}, and carried forward by ${mainVoices}.`;
    headline = `${year}: Days in Full Motion`;
    humanSubheadline = `Unfiltered laughter, spontaneous plans, and unforgettable milestones`;
  } else if (dominantMood === "cinema") {
    archetype = "The Midnight Storyteller";
    archetypeSummary = `Your defining moments in ${year} arrived after dark—honest exchanges around ${peakHourLabel}, quiet turning points, and frames that still linger.`;
    headline = `${year}: After Hours`;
    humanSubheadline = `Quiet breakthroughs, after-midnight truths, and moments worth keeping`;
  }

  const earlyPool = messages.slice(0, Math.max(1, Math.floor(messages.length * 0.35)));
  const midPool = messages.slice(
    Math.floor(messages.length * 0.35),
    Math.max(2, Math.floor(messages.length * 0.72))
  );
  const latePool = messages.slice(Math.floor(messages.length * 0.72));

  const sliceBlend = (pool: ParsedMessage[], fallback: AestheticMode): MoodBlend => {
    if (pool.length === 0) {
      return fallback === "scrapbook"
        ? { scrapbook: 64, kinetic: 20, cinema: 16 }
        : fallback === "kinetic"
          ? { scrapbook: 18, kinetic: 66, cinema: 16 }
          : { scrapbook: 22, kinetic: 14, cinema: 64 };
    }
    const w = pool.reduce((acc, m) => acc + m.sentiment.warmth, 0);
    const e = pool.reduce((acc, m) => acc + m.sentiment.energy, 0);
    const d = pool.reduce((acc, m) => acc + m.sentiment.depth, 0);
    return computeBlend(w, e, d);
  };

  const mediaIds = media.map((m) => m.id);
  const pickMedia = (offset: number, count = 2): string[] => {
    if (mediaIds.length === 0) return [];
    const out: string[] = [];
    for (let i = 0; i < Math.min(count, mediaIds.length); i++) {
      out.push(mediaIds[(offset + i) % mediaIds.length]);
    }
    return out;
  };

  const ch1Mode = dominantMood;
  const ch2Blend = sliceBlend(earlyPool, "scrapbook");
  const ch2Mode: AestheticMode = "scrapbook";
  const ch3Mode: AestheticMode = "kinetic";
  const ch4Blend = sliceBlend(midPool, "scrapbook");
  const ch4Mode = dominantFromBlend(ch4Blend);
  const ch5Blend = sliceBlend(latePool, "cinema");
  const ch5Mode: AestheticMode = "cinema";
  const ch6Mode: AestheticMode = overallBlend.scrapbook >= 25 ? "scrapbook" : dominantMood;

  const paletteSet = Array.from(
    new Set(
      media.flatMap((m) => m.palette).concat([
        MODE_PALETTES[dominantMood].accent,
        "#18181B",
        "#F4EFE6",
      ])
    )
  ).slice(0, 5);

  const chapters: ChapterSlide[] = [
    {
      id: "ch-1-opening",
      index: 0,
      eyebrow: `${year} · THE STORY SO FAR`,
      dateLabel: `${peakMonth} Peak`,
      title: headline,
      narrative:
        cleanNote ||
        `Across ${activeDays} unforgettable days, ${mainVoices} traded stories that started as ordinary messages and grew into the soundtrack of ${year}.`,
      highlights: [
        `Peak season: ${peakMonth}`,
        `Favorite hour: ${peakHourLabel}`,
        topWords[0] ? `Recurring thread: "${topWords[0].word}"` : `${media.length} captured frames`,
      ],
      dominantMode: ch1Mode,
      blendWeights: overallBlend,
      accentColor: MODE_PALETTES[ch1Mode].accent,
      bgColor: MODE_PALETTES[ch1Mode].bg,
      inkColor: MODE_PALETTES[ch1Mode].ink,
      mediaIds: pickMedia(0, 1),
      transitionEffect: MODE_PALETTES[ch1Mode].transition,
      durationSec: 4.4,
    },
    {
      id: "ch-2-warm-moment",
      index: 1,
      eyebrow: warmestCluster
        ? `${warmestCluster.dateLabel.toUpperCase()} · ${warmestCluster.timeOfDayLabel.toUpperCase()}`
        : `SPRING KEEPSAKE · ${year}`,
      dateLabel: warmestCluster?.dateLabel,
      title: "The Conversation That Felt Like Home",
      narrative: warmestCluster
        ? `On ${warmestCluster.dateLabel} (${warmestCluster.timeOfDayLabel.toLowerCase()}), the conversation slowed down into genuine warmth—small check-ins that made the whole month softer.`
        : `Even the quietest afternoons carried a thread of gratitude, shared jokes, and unhurried presence.`,
      quote: pickBestQuote(warmestCluster?.messages || earlyPool, "warmth"),
      exchanges: extractExchangeLines(warmestCluster),
      highlights: [
        `${warmestCluster?.messages.length || 6} messages in this moment`,
        `Tone: Warm & unhurried`,
      ],
      dominantMode: ch2Mode,
      blendWeights: ch2Blend,
      accentColor: MODE_PALETTES[ch2Mode].accent,
      bgColor: MODE_PALETTES[ch2Mode].bg,
      inkColor: MODE_PALETTES[ch2Mode].ink,
      mediaIds: pickMedia(1, 2),
      transitionEffect: MODE_PALETTES[ch2Mode].transition,
      durationSec: 5.0,
    },
    {
      id: "ch-3-peak-energy",
      index: 2,
      eyebrow: liveliestCluster
        ? `${liveliestCluster.dateLabel.toUpperCase()} · FULL ENERGY`
        : `${peakMonth.toUpperCase()} · PEAK SEASON`,
      dateLabel: liveliestCluster?.dateLabel || peakMonth,
      title: `When ${peakMonth} Lit Everything Up`,
      narrative: liveliestCluster
        ? `Around ${liveliestCluster.dateLabel}, nobody held back—fast replies, excitement, and the kind of momentum you could feel through the screen.`
        : `${peakMonth} became the liveliest stretch of your ${year}, peaking right around ${peakHourLabel}.`,
      quote: pickBestQuote(liveliestCluster?.messages || midPool, "energy"),
      exchanges: extractExchangeLines(liveliestCluster),
      highlights: [
        `${longestStreakDays}-day nonstop streak`,
        `Most active in ${peakMonth}`,
      ],
      dominantMode: ch3Mode,
      blendWeights: { scrapbook: 15, kinetic: 68, cinema: 17 },
      accentColor: MODE_PALETTES[ch3Mode].accent,
      bgColor: MODE_PALETTES[ch3Mode].bg,
      inkColor: MODE_PALETTES[ch3Mode].ink,
      mediaIds: pickMedia(2, 1),
      transitionEffect: MODE_PALETTES[ch3Mode].transition,
      durationSec: 4.8,
    },
    {
      id: "ch-4-recurring-threads",
      index: 3,
      eyebrow: `ALL YEAR · WHAT YOU KEPT COMING BACK TO`,
      dateLabel: `${year} Highlights`,
      title: topWords[0]
        ? `Always Talking About ${topWords[0].word.charAt(0).toUpperCase() + topWords[0].word.slice(1)}`
        : "The Running Threads Between You",
      narrative:
        topTopicWords.length > 0
          ? `Whenever the chat came alive, it circled back to ${topicPhrase}${
              topEmojis.length > 0
                ? `—punctuated by ${topEmojis.slice(0, 3).map((e) => e.emoji).join(" ")}`
                : ""
            }.`
          : `Some stories aren't one single day—they're the inside jokes and steady check-ins that threaded through every month.`,
      quote: pickBestQuote(midPool.length ? midPool : messages, "energy"),
      highlights: topWords.slice(0, 3).map((w) => `"${w.word}" came up ${w.count}×`),
      dominantMode: ch4Mode,
      blendWeights: ch4Blend,
      accentColor: MODE_PALETTES[ch4Mode].accent,
      bgColor: MODE_PALETTES[ch4Mode].bg,
      inkColor: MODE_PALETTES[ch4Mode].ink,
      mediaIds: pickMedia(3, 2),
      transitionEffect: MODE_PALETTES[ch4Mode].transition,
      durationSec: 4.6,
    },
    {
      id: "ch-5-after-hours",
      index: 4,
      eyebrow: lateNightCluster
        ? `${lateNightCluster.dateLabel.toUpperCase()} · ${formatClock(lateNightCluster.startTs)}`
        : `AFTER MIDNIGHT · ${peakHourLabel}`,
      dateLabel: lateNightCluster?.dateLabel || "Late Night",
      title: "The Honest Hours After Midnight",
      narrative: lateNightCluster
        ? `Late on ${lateNightCluster.dateLabel}, the small talk faded. What stayed were longer thoughts, real honesty, and the kind of exchange you don't forget.`
        : `Once the day quieted down around ${peakHourLabel}, the conversations gained real weight and clarity.`,
      quote: pickBestQuote(lateNightCluster?.messages || latePool, "depth"),
      exchanges: extractExchangeLines(lateNightCluster),
      highlights: [
        `Peak quiet hour: ${peakHourLabel}`,
        `Tone: Honest & reflective`,
      ],
      dominantMode: ch5Mode,
      blendWeights: ch5Blend,
      accentColor: MODE_PALETTES[ch5Mode].accent,
      bgColor: MODE_PALETTES[ch5Mode].bg,
      inkColor: MODE_PALETTES[ch5Mode].ink,
      mediaIds: pickMedia(4, 1),
      transitionEffect: MODE_PALETTES[ch5Mode].transition,
      durationSec: 5.0,
    },
    {
      id: "ch-6-closing",
      index: 5,
      eyebrow: `EPILOGUE · UNTIL NEXT DECEMBER`,
      dateLabel: `December ${year}`,
      title: archetype,
      narrative: archetypeSummary,
      highlights: [
        `${mainVoices}`,
        `${activeDays} days woven into ${year}`,
      ],
      dominantMode: ch6Mode,
      blendWeights: overallBlend,
      accentColor: MODE_PALETTES[ch6Mode].accent,
      bgColor: MODE_PALETTES[ch6Mode].bg,
      inkColor: MODE_PALETTES[ch6Mode].ink,
      mediaIds: pickMedia(0, 2),
      transitionEffect: MODE_PALETTES[ch6Mode].transition,
      durationSec: 4.8,
    },
  ];

  return {
    id: `analysis-${Date.now()}`,
    year,
    headline,
    subheadline: humanSubheadline,
    archetype,
    archetypeSummary,
    overallBlend,
    dominantMood,
    stats: {
      totalMessages: messages.length,
      totalMedia: media.length,
      totalVideos: media.filter((m) => m.kind === "video").length,
      totalImages: media.filter((m) => m.kind === "image").length,
      activeDays,
      peakMonth,
      peakHourLabel,
      topSenders,
      topWords,
      topEmojis,
      longestStreakDays,
      platformsUsed: Array.from(platforms),
    },
    chapters,
    palette: paletteSet,
    generatedAt: Date.now(),
  };
}
