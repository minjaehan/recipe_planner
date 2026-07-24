import type { ImageAiRequest, ImageAiResponse } from '@recipe-planner/shared';
import { generateDishImage } from './image-ai';

/**
 * 이미지 AI Lambda 핸들러 (Gemini/Imagen).
 * event 는 ImageAiRequest({ recipe }), 반환은 ImageAiResponse({ image }).
 */
export async function handler(
  event: ImageAiRequest,
): Promise<ImageAiResponse> {
  const image = await generateDishImage(event.recipe);
  return { image };
}
