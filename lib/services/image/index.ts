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
import { IMAGE } from '../../config/pipeline';

export function createImageAnalysisPipeline(): ImageAnalysisPipeline {
  return new ImageAnalysisPipeline({
    imageAnalyzer:       new GeminiUnifiedAnalyzer(),
    reverseImageProvider: new TavilyReverseImageProvider(),
    metadataExtractor:   new BufferMetadataExtractor(),
    timeoutMs:           IMAGE.timeoutMs,
    maxSizeBytes:        IMAGE.maxSizeBytes,
    minDimensionPx:      IMAGE.minDimensionPx,
  });
}
