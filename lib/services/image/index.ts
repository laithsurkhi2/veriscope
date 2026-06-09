/**
 * lib/services/image/index.ts
 *
 * Factory that wires all image analysis providers into the pipeline.
 * One Gemini call (GeminiUnifiedAnalyzer) replaces the previous
 * three-provider architecture.
 */

export { GeminiUnifiedAnalyzer } from './gemini';
export { BufferMetadataExtractor } from './metadata';
export { TavilyReverseImageProvider } from './reverseSearch';

import { ImageAnalysisPipeline } from '../../image-analysis/pipeline';
import { GeminiUnifiedAnalyzer } from './gemini';
import { BufferMetadataExtractor } from './metadata';
import { TavilyReverseImageProvider } from './reverseSearch';

export function createImageAnalysisPipeline(): ImageAnalysisPipeline {
  return new ImageAnalysisPipeline({
    imageAnalyzer:       new GeminiUnifiedAnalyzer(),
    reverseImageProvider: new TavilyReverseImageProvider(),
    metadataExtractor:   new BufferMetadataExtractor(),
    timeoutMs:           90_000,
    maxSizeBytes:        20 * 1024 * 1024,
    minDimensionPx:      50,
  });
}
