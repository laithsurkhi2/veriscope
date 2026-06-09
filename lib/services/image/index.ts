/**
 * lib/services/image/index.ts
 *
 * Factory that wires all image analysis providers into
 * the ImageAnalysisPipeline from lib/image-analysis/.
 */

export { GeminiAIDetectionProvider, GeminiManipulationDetectionProvider } from './gemini';
export { BufferMetadataExtractor } from './metadata';
export { TavilyReverseImageProvider } from './reverseSearch';

import { ImageAnalysisPipeline } from '../../image-analysis/pipeline';
import { GeminiAIDetectionProvider, GeminiManipulationDetectionProvider } from './gemini';
import { BufferMetadataExtractor } from './metadata';
import { TavilyReverseImageProvider } from './reverseSearch';

/**
 * Creates a fully wired ImageAnalysisPipeline.
 * Throws if GEMINI_API_KEY or TAVILY_API_KEY is missing.
 */
export function createImageAnalysisPipeline(): ImageAnalysisPipeline {
  return new ImageAnalysisPipeline({
    aiDetectionProvider:  new GeminiAIDetectionProvider(),
    manipulationProvider: new GeminiManipulationDetectionProvider(),
    reverseImageProvider: new TavilyReverseImageProvider(),
    metadataExtractor:    new BufferMetadataExtractor(),
    timeoutMs:            30_000,
    maxSizeBytes:         20 * 1024 * 1024,
    minDimensionPx:       50,
  });
}
