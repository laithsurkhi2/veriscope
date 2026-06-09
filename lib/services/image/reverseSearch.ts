/**
 * lib/services/image/reverseSearch.ts
 *
 * IReverseImageProvider implementation using Tavily to find
 * the earliest known publication context for an image.
 *
 * True pixel-level reverse image search (Google Images, TinEye)
 * requires a dedicated reverse-image API. This implementation
 * uses the image's metadata and Gemini-extracted context to
 * build a targeted Tavily search — finding where the image has
 * appeared before and what it was originally used to illustrate.
 *
 * When a dedicated reverse image API is added (e.g. SerpAPI's
 * Google Images or TinEye), it slots in as a second provider
 * in the ImageAnalysisPipeline without touching this file.
 */

import type { IReverseImageProvider, ReverseImageProviderResult } from '../../image-analysis/types';
import type { ImageInput } from '../../types/domain';
import type { ReverseImageSearchResult, MatchedImageURL } from '../../types/api';
import { toURLString, toISODateString } from '../../types/domain';

// ─────────────────────────────────────────────────────────────
// GEMINI IMAGE DESCRIPTION (to generate search query)
// ─────────────────────────────────────────────────────────────

interface GeminiDescribeResponse {
  candidates: Array<{
    content: { parts: Array<{ text: string }> };
  }>;
}

async function describeImageWithGemini(
  apiKey: string,
  image: ImageInput,
): Promise<string | null> {
  const base64  = image.buffer.toString('base64');
  const mime    = `image/${image.format === 'jpg' ? 'jpeg' : image.format}`;

  const prompt = 'Describe this image in 1–2 sentences suitable for a web search. Focus on the subject, setting, and any visible text or notable elements. Be specific and factual. Output only the description, no preamble.';

  const body = {
    contents: [{ parts: [
      { inline_data: { mime_type: mime, data: base64 } },
      { text: prompt },
    ]}],
    generationConfig: { temperature: 0.1, maxOutputTokens: 150 },
  };

  try {
    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent?key=${apiKey}`,
      {
        method:  'POST',
        headers: { 'Content-Type': 'application/json' },
        body:    JSON.stringify(body),
        signal:  AbortSignal.timeout(15_000),
      },
    );
    if (!response.ok) return null;
    const data = await response.json() as GeminiDescribeResponse;
    return data.candidates?.[0]?.content?.parts?.[0]?.text?.trim() ?? null;
  } catch {
    return null;
  }
}

// ─────────────────────────────────────────────────────────────
// REVERSE SEARCH PROVIDER
// ─────────────────────────────────────────────────────────────

export class TavilyReverseImageProvider implements IReverseImageProvider {
  readonly name = 'tavily-reverse-image';

  private readonly tavilyKey: string;
  private readonly geminiKey: string;

  constructor() {
    const tavilyKey = process.env['TAVILY_API_KEY'];
    const geminiKey = process.env['GEMINI_API_KEY'];

    if (!tavilyKey) throw new Error('TAVILY_API_KEY is not set.');
    if (!geminiKey) throw new Error('GEMINI_API_KEY is not set.');

    this.tavilyKey = tavilyKey;
    this.geminiKey = geminiKey;
  }

  async search(image: ImageInput): Promise<ReverseImageProviderResult> {
    const startedAt = Date.now();

    // Step 1: Get an image description from Gemini to use as search query
    const description = await describeImageWithGemini(this.geminiKey, image);
    if (!description) {
      return {
        ok:      false,
        code:    'provider_error',
        message: 'Could not generate image description for reverse search.',
      };
    }

    // Step 2: Search Tavily with the description
    const query = `"${description.slice(0, 200)}" image source original`;

    let response: Response;
    try {
      response = await fetch('https://api.tavily.com/search', {
        method:  'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          api_key:             this.tavilyKey,
          query,
          search_depth:        'basic',
          topic:               'general',
          max_results:         8,
          include_answer:      false,
          include_raw_content: false,
        }),
        signal: AbortSignal.timeout(15_000),
      });
    } catch (err) {
      const isTimeout = err instanceof Error && err.name === 'TimeoutError';
      return {
        ok:      false,
        code:    isTimeout ? 'timeout' : 'provider_error',
        message: String(err),
      };
    }

    if (!response.ok) {
      return {
        ok:      false,
        code:    'provider_error',
        message: `Tavily returned HTTP ${response.status}`,
      };
    }

    const data = await response.json() as {
      results: Array<{
        url: string;
        title: string;
        content: string;
        published_date?: string;
        score: number;
      }>;
    };

    // Step 3: Map results to MatchedImageURL
    const matchedUrls: MatchedImageURL[] = data.results
      .filter((r) => r.score > 0.3)
      .map((r) => {
        try {
          return {
            url:         toURLString(r.url),
            domain:      new URL(r.url).hostname.replace(/^www\./, ''),
            firstSeenAt: r.published_date
              ? toISODateString(new Date(r.published_date).toISOString())
              : null,
            similarity: Math.round(r.score * 100),
          };
        } catch {
          return null;
        }
      })
      .filter((r): r is MatchedImageURL => r !== null);

    // Earliest known date across all matches
    const dates = matchedUrls
      .filter((m) => m.firstSeenAt !== null)
      .map((m) => new Date(m.firstSeenAt!).getTime());
    const earliestKnownDate = dates.length > 0
      ? toISODateString(new Date(Math.min(...dates)).toISOString())
      : null;

    // Contextual claims extracted from result snippets
    const contextualClaims = data.results
      .slice(0, 3)
      .map((r) => r.content.trim().slice(0, 200))
      .filter((c) => c.length > 20);

    return {
      ok:     true,
      result: { earliestKnownDate, matchedUrls, contextualClaims },
      durationMs: Date.now() - startedAt,
    };
  }
}
