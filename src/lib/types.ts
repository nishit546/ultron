export type MemoryCategory =
  | "identity"
  | "goal"
  | "preference"
  | "person"
  | "task"
  | "watchlist"
  | "meeting_summary";

export interface MemoryItem {
  id: string;
  category: MemoryCategory;
  content: string;
  createdAt: string;
  updatedAt: string;
}

export interface CalendarActionDraft {
  title: string;
  startIso: string;
  endIso: string;
  description?: string;
  created?: boolean;
  htmlLink?: string;
  needsWriteScope?: boolean;
}

export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  text: string;
  timestamp: string;
  calendarAction?: CalendarActionDraft;
}

export interface CalendarEventItem {
  id: string;
  summary: string;
  start: string;
  end: string;
  location?: string;
  htmlLink?: string;
}

export interface YouTubeVideoItem {
  id: string;
  title: string;
  publishedAt: string;
  viewCount: string;
  likeCount: string;
  commentCount: string;
  thumbnail?: string;
}

export interface YouTubeCommentItem {
  id: string;
  videoId: string;
  videoTitle?: string;
  author: string;
  text: string;
  likeCount: number;
  publishedAt: string;
}

export interface YouTubeDashboardData {
  channel: {
    id: string;
    title: string;
    subscriberCount: string;
    viewCount: string;
    videoCount: string;
    thumbnail?: string;
  };
  videos: YouTubeVideoItem[];
  comments: YouTubeCommentItem[];
}

export interface GoogleAuthStatus {
  connected: boolean;
  email?: string;
  name?: string;
  scopes: string[];
  hasCalendarRead: boolean;
  hasCalendarWrite: boolean;
  hasYoutubeRead: boolean;
  hasYoutubeWrite: boolean;
  configured: boolean;
}

export interface MorningBriefData {
  greeting: string;
  calendarSummary: string;
  youtubeSummary: string;
  marketBrief: string;
  spokenSummary: string;
  disclaimer: string;
  sources?: { title: string; uri: string }[];
  generatedAt: string;
}
