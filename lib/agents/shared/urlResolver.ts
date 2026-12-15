/**
 * lib/agents/shared/urlResolver.ts
 *
 * Turns a pasted URL (article, tweet, TikTok, Reddit post, ...) into the text
 * the claim extractor should read. Shared by the LangGraph pipeline (active)
 * and the legacy pipeline.
 */

import { optionalEnv } from '../../config/env';

export const SOCIAL_DOMAINS = new Set([
  'twitter.com', 'x.com',
  'instagram.com',
  'facebook.com', 'fb.com', 'fb.watch',
  'tiktok.com', 'vm.tiktok.com',
  'reddit.com', 'redd.it', 'old.reddit.com', 'www.reddit.com',
  'threads.net',
  'linkedin.com',
  'youtube.com', 'youtu.be',
]);

export function looksLikeUrl(text: string): boolean {
  const t = text.trim();
  return t.startsWith('http://') || t.startsWith('https://');
}

/**
 * For URL inputs, resolve the actual content so the claim extractor sees what
 * the page/tweet says rather than the bare URL string.
 *
 * Social URL strategy (in order):
 *   1. Tavily /extract  — works when the tweet is publicly cached
 *   2. Twitter oEmbed   — Twitter's own public embedding API; no auth required,
 *                         returns tweet text for any public tweet
 *   3. Jina AI reader   — general-purpose reader that can bypass some blocks
 *
 * Non-social URL strategy:
 *   1. Tavily /extract
 *   2. Tavily /search   — news-search fallback using the URL as query
 */
export async function resolveUrlToText(url: string, isSocial: boolean): Promise<string | null> {
  const apiKey = optionalEnv('TAVILY_API_KEY');
  if (!apiKey) return null;

  // ── Strategy 1: Tavily extract (works for most pages, rarely for Twitter) ──
  try {
    const extractRes = await fetch('https://api.tavily.com/extract', {
      method:  'POST',
      headers: { 'Content-Type': 'application/json' },
      body:    JSON.stringify({ api_key: apiKey, urls: [url] }),
      signal:  AbortSignal.timeout(10_000),
    });
    if (extractRes.ok) {
      const extractData = await extractRes.json() as {
        results?: Array<{ url: string; raw_content?: string }>;
      };
      const content = extractData.results?.[0]?.raw_content?.trim();
      if (content && content.length > 50) {
        return isSocial
          ? `Post from ${url} — extract the claim THIS post makes:\n\n${content}`
          : content;
      }
    }
  } catch { /* fall through */ }

  if (!isSocial) {
    // ── Non-social: Tavily search fallback ────────────────────
    try {
      const response = await fetch('https://api.tavily.com/search', {
        method:  'POST',
        headers: { 'Content-Type': 'application/json' },
        body:    JSON.stringify({
          api_key:        apiKey,
          query:          url,
          topic:          'news',
          search_depth:   'basic',
          max_results:    5,
          include_answer: true,
        }),
        signal: AbortSignal.timeout(10_000),
      });
      if (!response.ok) return null;
      const data = await response.json() as {
        answer?: string;
        results?: Array<{ title: string; content: string }>;
      };
      const parts: string[] = [];
      if (data.answer && data.answer.length > 20) parts.push(`Summary: ${data.answer}`);
      for (const r of (data.results ?? []).slice(0, 4)) {
        if (r.title && r.content) parts.push(`${r.title}: ${r.content}`);
      }
      return parts.length ? parts.join('\n\n') : null;
    } catch {
      return null;
    }
  }

  // ── Social strategies 2+: platform-specific APIs ─────────
  let hostname = '';
  try { hostname = new URL(url).hostname.replace(/^www\./, ''); } catch { /* ignore */ }

  // Twitter / X — public oEmbed
  if (hostname === 'twitter.com' || hostname === 'x.com') {
    const text = await fetchTweetViaOEmbed(url);
    if (text) return wrap(url, text);
  }

  // TikTok — public oEmbed (returns caption as `title`)
  if (hostname === 'tiktok.com' || hostname === 'vm.tiktok.com') {
    const text = await fetchTikTokViaOEmbed(url);
    if (text) return wrap(url, text);
  }

  // Reddit — public JSON API, no auth required
  if (hostname === 'reddit.com' || hostname === 'old.reddit.com' || hostname === 'redd.it') {
    const text = await fetchRedditPost(url);
    if (text) return wrap(url, text);
  }

  // YouTube — public oEmbed (title only, but still useful for claim extraction)
  if (hostname === 'youtube.com' || hostname === 'youtu.be') {
    const text = await fetchYouTubeViaOEmbed(url);
    if (text) return wrap(url, text);
  }

  // Instagram / Facebook / Threads / LinkedIn — no public API without auth.
  // Jina reader is our best shot.
  const jinaText = await fetchViaJina(url);
  if (jinaText) return wrap(url, jinaText);

  return null;
}

function wrap(url: string, content: string): string {
  return `Post from ${url} — extract the claim THIS post makes:\n\n${content}`;
}

/**
 * Twitter's public oEmbed endpoint — used by publishers to embed tweets.
 * No API key required. Returns tweet text extracted from the embed HTML.
 */
async function fetchTweetViaOEmbed(tweetUrl: string): Promise<string | null> {
  try {
    const apiUrl = `https://publish.x.com/oembed?url=${encodeURIComponent(tweetUrl)}&omit_script=true`;
    const res = await fetch(apiUrl, {
      headers: { 'Accept': 'application/json' },
      signal:  AbortSignal.timeout(8_000),
    });
    if (!res.ok) return null;

    const data = await res.json() as {
      html?: string;
      author_name?: string;
    };
    if (!data.html) return null;

    // Extract text from inside the <p> tag of the blockquote
    const pMatch = data.html.match(/<p[^>]*>([\s\S]*?)<\/p>/);
    if (!pMatch?.[1]) return null;

    const rawText = pMatch[1]
      .replace(/<a[^>]*>(.*?)<\/a>/gi, '$1')  // links → link text
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(/&amp;/g, '&')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&quot;/g, '"')
      .replace(/&#39;/g, "'")
      .replace(/&mdash;/g, '—')
      .replace(/<[^>]+>/g, '')               // strip remaining tags
      .trim();

    if (rawText.length < 10) return null;

    const author = data.author_name ? `${data.author_name}: ` : '';
    return `${author}${rawText}`;
  } catch {
    return null;
  }
}

/**
 * TikTok public oEmbed — returns the video caption as `title`.
 */
async function fetchTikTokViaOEmbed(videoUrl: string): Promise<string | null> {
  try {
    const apiUrl = `https://www.tiktok.com/oembed?url=${encodeURIComponent(videoUrl)}`;
    const res = await fetch(apiUrl, {
      headers: { 'Accept': 'application/json', 'User-Agent': 'Mozilla/5.0' },
      signal:  AbortSignal.timeout(8_000),
    });
    if (!res.ok) return null;
    const data = await res.json() as { title?: string; author_name?: string };
    const caption = data.title?.trim();
    if (!caption || caption.length < 5) return null;
    const author = data.author_name ? `${data.author_name}: ` : '';
    return `${author}${caption}`;
  } catch {
    return null;
  }
}

/**
 * Reddit public JSON API — appends `.json` to the post URL to get structured data.
 * Returns the post title + body text (for text posts) or linked URL.
 */
async function fetchRedditPost(postUrl: string): Promise<string | null> {
  try {
    // Normalise: redd.it short URLs redirect to www.reddit.com, Jina handles that
    let jsonUrl = postUrl.replace(/\?.*$/, '').replace(/\/$/, '') + '.json';
    // Force www to avoid redirect loops on old.reddit.com
    jsonUrl = jsonUrl.replace('old.reddit.com', 'www.reddit.com');

    const res = await fetch(jsonUrl, {
      headers: {
        'Accept': 'application/json',
        'User-Agent': 'fact-checker-bot/1.0',
      },
      signal: AbortSignal.timeout(8_000),
    });
    if (!res.ok) return null;

    const data = await res.json() as Array<{
      data: { children: Array<{ data: { title: string; selftext?: string; url?: string; subreddit?: string } }> };
    }>;

    const post = data[0]?.data?.children?.[0]?.data;
    if (!post?.title) return null;

    const parts: string[] = [`r/${post.subreddit ?? 'unknown'} — ${post.title}`];
    if (post.selftext && post.selftext.trim().length > 10) {
      parts.push(post.selftext.trim().slice(0, 1000));
    } else if (post.url && !post.url.includes('reddit.com')) {
      parts.push(`Link: ${post.url}`);
    }
    return parts.join('\n\n');
  } catch {
    return null;
  }
}

/**
 * YouTube public oEmbed — returns the video title.
 */
async function fetchYouTubeViaOEmbed(videoUrl: string): Promise<string | null> {
  try {
    const apiUrl = `https://www.youtube.com/oembed?url=${encodeURIComponent(videoUrl)}&format=json`;
    const res = await fetch(apiUrl, {
      headers: { 'Accept': 'application/json' },
      signal:  AbortSignal.timeout(8_000),
    });
    if (!res.ok) return null;
    const data = await res.json() as { title?: string; author_name?: string };
    const title = data.title?.trim();
    if (!title || title.length < 5) return null;
    const author = data.author_name ? ` by ${data.author_name}` : '';
    return `YouTube video: "${title}"${author}`;
  } catch {
    return null;
  }
}

/**
 * Jina AI reader — fetches and converts any URL to clean text.
 * Free tier is rate-limited; add JINA_API_KEY env var for higher limits.
 */
async function fetchViaJina(url: string): Promise<string | null> {
  try {
    const jinaKey = optionalEnv('JINA_API_KEY');
    const headers: Record<string, string> = {
      'Accept': 'text/plain',
      'X-Return-Format': 'text',
    };
    if (jinaKey) headers['Authorization'] = `Bearer ${jinaKey}`;

    const res = await fetch(`https://r.jina.ai/${url}`, {
      headers,
      signal: AbortSignal.timeout(12_000),
    });
    if (!res.ok) return null;

    const text = (await res.text()).trim();
    return text.length > 50 ? text.slice(0, 3000) : null;
  } catch {
    return null;
  }
}
