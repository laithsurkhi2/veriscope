/**
 * lib/agents/image/pipeline.ts
 *
 * ✅ ACTIVE — entry point used by app/api/image/route.ts.
 *
 * Thin wrapper around the image analysis pipeline. Imported lazily so the
 * service constructors (which validate env vars) only run during actual
 * request handling, not at cold-start.
 */

import type { ImageInput } from '../../types/domain';
import type { ImageAnalysisPipelineResult } from '../../image-analysis/types';

export async function runImageAnalysisPipeline(
  image: ImageInput,
  userQuestion?: string,
): Promise<ImageAnalysisPipelineResult> {
  const { createImageAnalysisPipeline } = await import('../../services/image/index');
  const pipeline = createImageAnalysisPipeline();
  return pipeline.analyse(image, userQuestion);
}
