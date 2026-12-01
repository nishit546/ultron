import type {
  CalendarEventItem,
  YouTubeCommentItem,
  YouTubeDashboardData,
  YouTubeVideoItem,
} from "./types";

export async function fetchTodayCalendarEvents(
  accessToken: string,
  timeZone = "Asia/Kolkata"
): Promise<CalendarEventItem[]> {
  const now = new Date();
  const startOfDay = new Date(now);
  startOfDay.setHours(0, 0, 0, 0);
  const endOfDay = new Date(now);
  endOfDay.setHours(23, 59, 59, 999);

  const params = new URLSearchParams({
    timeMin: startOfDay.toISOString(),
    timeMax: endOfDay.toISOString(),
    singleEvents: "true",
    orderBy: "startTime",
    timeZone,
    maxResults: "20",
  });

  const res = await fetch(
    `https://www.googleapis.com/calendar/v3/calendars/primary/events?${params}`,
    {
      headers: { Authorization: `Bearer ${accessToken}` },
      cache: "no-store",
    }
  );

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Calendar API error (${res.status}): ${errText}`);
  }

  const data = await res.json();
  const items = Array.isArray(data.items) ? data.items : [];
  return items.map((ev: Record<string, unknown>) => {
    const startObj = (ev.start as Record<string, string>) || {};
    const endObj = (ev.end as Record<string, string>) || {};
    return {
      id: String(ev.id || ""),
      summary: String(ev.summary || "(No title)"),
      start: startObj.dateTime || startObj.date || "",
      end: endObj.dateTime || endObj.date || "",
      location: ev.location ? String(ev.location) : undefined,
      htmlLink: ev.htmlLink ? String(ev.htmlLink) : undefined,
    };
  });
}

export async function createCalendarEvent(
  accessToken: string,
  event: {
    title: string;
    startIso: string;
    endIso: string;
    description?: string;
  }
): Promise<{ id: string; htmlLink?: string }> {
  const res = await fetch(
    "https://www.googleapis.com/calendar/v3/calendars/primary/events",
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        summary: event.title,
        description: event.description || "Scheduled by ULTRON",
        start: { dateTime: event.startIso },
        end: { dateTime: event.endIso },
      }),
    }
  );

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Calendar create error (${res.status}): ${errText}`);
  }
  const data = await res.json();
  return { id: data.id, htmlLink: data.htmlLink };
}

export async function fetchYouTubeDashboard(
  accessToken: string
): Promise<YouTubeDashboardData> {
  // 1. Fetch user's channel
  const chRes = await fetch(
    "https://www.googleapis.com/youtube/v3/channels?part=snippet,statistics,contentDetails&mine=true",
    {
      headers: { Authorization: `Bearer ${accessToken}` },
      cache: "no-store",
    }
  );
  if (!chRes.ok) {
    throw new Error(`YouTube channels error (${chRes.status}): ${await chRes.text()}`);
  }
  const chData = await chRes.json();
  const ch = chData.items?.[0];
  if (!ch) {
    throw new Error("No YouTube channel found for this Google account.");
  }

  const uploadsPlaylistId = ch.contentDetails?.relatedPlaylists?.uploads;
  const videos: YouTubeVideoItem[] = [];

  if (uploadsPlaylistId) {
    const plRes = await fetch(
      `https://www.googleapis.com/youtube/v3/playlistItems?part=snippet,contentDetails&playlistId=${encodeURIComponent(
        uploadsPlaylistId
      )}&maxResults=6`,
      { headers: { Authorization: `Bearer ${accessToken}` }, cache: "no-store" }
    );
    if (plRes.ok) {
      const plData = await plRes.json();
      const videoIds = (plData.items || [])
        .map((i: { contentDetails?: { videoId?: string } }) => i.contentDetails?.videoId)
        .filter(Boolean) as string[];

      if (videoIds.length > 0) {
        const vRes = await fetch(
          `https://www.googleapis.com/youtube/v3/videos?part=snippet,statistics&id=${videoIds.join(
            ","
          )}`,
          { headers: { Authorization: `Bearer ${accessToken}` }, cache: "no-store" }
        );
        if (vRes.ok) {
          const vData = await vRes.json();
          for (const v of vData.items || []) {
            videos.push({
              id: v.id,
              title: v.snippet?.title || "Untitled",
              publishedAt: v.snippet?.publishedAt || "",
              viewCount: v.statistics?.viewCount || "0",
              likeCount: v.statistics?.likeCount || "0",
              commentCount: v.statistics?.commentCount || "0",
              thumbnail: v.snippet?.thumbnails?.medium?.url,
            });
          }
        }
      }
    }
  }

  // Fetch top comments across latest 3 videos
  const comments: YouTubeCommentItem[] = [];
  for (const vid of videos.slice(0, 3)) {
    const cRes = await fetch(
      `https://www.googleapis.com/youtube/v3/commentThreads?part=snippet&videoId=${encodeURIComponent(
        vid.id
      )}&order=relevance&maxResults=5`,
      { headers: { Authorization: `Bearer ${accessToken}` }, cache: "no-store" }
    );
    if (cRes.ok) {
      const cData = await cRes.json();
      for (const thread of cData.items || []) {
        const top = thread.snippet?.topLevelComment;
        if (!top) continue;
        comments.push({
          id: top.id,
          videoId: vid.id,
          videoTitle: vid.title,
          author: top.snippet?.authorDisplayName || "Viewer",
          text: top.snippet?.textDisplay || top.snippet?.textOriginal || "",
          likeCount: Number(top.snippet?.likeCount || 0),
          publishedAt: top.snippet?.publishedAt || "",
        });
      }
    }
  }

  return {
    channel: {
      id: ch.id,
      title: ch.snippet?.title || "My Channel",
      subscriberCount: ch.statistics?.subscriberCount || "0",
      viewCount: ch.statistics?.viewCount || "0",
      videoCount: ch.statistics?.videoCount || "0",
      thumbnail: ch.snippet?.thumbnails?.default?.url,
    },
    videos,
    comments: comments.slice(0, 10),
  };
}

export async function postYouTubeCommentReply(
  accessToken: string,
  parentId: string,
  textOriginal: string
): Promise<{ id: string }> {
  const res = await fetch(
    "https://www.googleapis.com/youtube/v3/comments?part=snippet",
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        snippet: {
          parentId,
          textOriginal,
        },
      }),
    }
  );
  if (!res.ok) {
    throw new Error(`YouTube reply error (${res.status}): ${await res.text()}`);
  }
  const data = await res.json();
  return { id: data.id };
}
