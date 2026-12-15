/**
 * lib/services/image/textExtraction.ts
 *
 * Reads the text out of an image (a screenshot of a post, a headline, a meme)
 * so the claim in it can be checked exactly like a typed claim.
 *
 * One call to the OpenRouter model (GPT-4o-mini can read images) with the image
 * as a data URL. It returns the text as written and the main factual claim
 * from it; the claim then goes through the normal text pipeline (/api/verify).
 * Nothing here judges whether the claim is true.
 */

import { OPENROUTER } from '../../config/ai';
import { optionalEnv } from '../../config/env';
import { IMAGE_TEXT_EXTRACTION } from '../../config/pipeline';

export type ImageTextResult =
  | { readonly ok: true; readonly text: string; readonly claim: string }
  | { readonly ok: false; readonly code: 'NO_TEXT' | 'AI_UNAVAILABLE' | 'AI_AUTH' | 'BAD_RESPONSE'; readonly message: string };

const PROMPT = `You read text out of images for a fact-checking app.

1. "text": copy ALL readable text in the image exactly as written (keep the original spelling; join lines with spaces). Ignore button labels, like/share counts, timestamps and usernames unless they are part of the statement.
2. "claim": the main factual claim the image is making, as ONE clear sentence in the image's own words. If the image quotes someone, keep who said it. Do not add facts that are not in the image, and do not judge whether it is true.
If the image has no readable text, or no factual claim, return empty strings.

Return ONLY JSON: {"text": "...", "claim": "..."}`;

export async function extractClaimFromImage(image: Buffer, mimeType: string): Promise<ImageTextResult> {
  const apiKey = optionalEnv('OPENROUTER_API_KEY');
  if (!apiKey) return { ok: false, code: 'AI_AUTH', message: 'OPENROUTER_API_KEY is not set.' };

  let res: Response;
  try {
    res = await fetch(`${OPENROUTER.baseUrl}/chat/completions`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: IMAGE_TEXT_EXTRACTION.model,
        temperature: 0,
        max_tokens: IMAGE_TEXT_EXTRACTION.maxTokens,
        response_format: { type: 'json_object' },
        messages: [{
          role: 'user',
          content: [
            { type: 'text', text: PROMPT },
            { type: 'image_url', image_url: { url: `data:${mimeType};base64,${image.toString('base64')}` } },
          ],
        }],
      }),
      signal: AbortSignal.timeout(IMAGE_TEXT_EXTRACTION.timeoutMs),
    });
  } catch (err) {
    return { ok: false, code: 'AI_UNAVAILABLE', message: `Could not reach the AI service: ${err instanceof Error ? err.message : String(err)}` };
  }
  if (res.status === 401 || res.status === 403) return { ok: false, code: 'AI_AUTH', message: 'The AI service rejected our credentials.' };
  if (!res.ok) return { ok: false, code: 'AI_UNAVAILABLE', message: `The AI service returned HTTP ${res.status}.` };

  try {
    const json = await res.json() as { choices?: { message?: { content?: string } }[] };
    const raw = (json.choices?.[0]?.message?.content ?? '').replace(/^```json\s*/i, '').replace(/```\s*$/, '').trim();
    const parsed = JSON.parse(raw) as { text?: unknown; claim?: unknown };
    const text = typeof parsed.text === 'string' ? parsed.text.trim() : '';
    const claim = typeof parsed.claim === 'string' ? parsed.claim.trim() : '';
    if (!claim && !text) return { ok: false, code: 'NO_TEXT', message: 'No readable claim was found in this image.' };
    return { ok: true, text, claim: (claim || text).slice(0, IMAGE_TEXT_EXTRACTION.maxClaimChars) };
  } catch {
    return { ok: false, code: 'BAD_RESPONSE', message: 'The AI service returned an unreadable answer.' };
  }
}
