import { GoogleGenAI } from '@google/genai';
import type { RecipeDetail } from '@recipe-planner/shared';

let client: GoogleGenAI | null = null;
function genai(): GoogleGenAI {
  if (!client) {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) throw new Error('GEMINI_API_KEY 가 설정되지 않았습니다.');
    client = new GoogleGenAI({ apiKey });
  }
  return client;
}

// 이미지 생성 모델(Imagen). 필요 시 환경변수 GEMINI_IMAGE_MODEL 로 교체.
const IMAGE_MODEL = process.env.GEMINI_IMAGE_MODEL ?? 'imagen-4.0-generate-001';

/**
 * 상세 레시피 → 전문 음식 사진 이미지 (base64 data URL).
 * Gemini(Imagen) generateImages 로 생성. 저장하지 않고 매번 재생성.
 */
export async function generateDishImage(recipe: RecipeDetail): Promise<string> {
  const res = await genai().models.generateImages({
    model: IMAGE_MODEL,
    prompt: buildImagePrompt(recipe),
    config: { numberOfImages: 1, aspectRatio: '1:1' },
  });
  const base64 = res.generatedImages?.[0]?.image?.imageBytes;
  if (!base64) throw new Error('AI 이미지 결과가 비어 있습니다.');
  return `data:image/png;base64,${base64}`;
}

function buildImagePrompt(recipe: RecipeDetail): string {
  const mainIngredients = recipe.ingredients
    .slice(0, 5)
    .map((i) => i.name)
    .join(', ');
  return [
    `Professional food photography of "${recipe.menuName}", a Korean home-cooked dish.`,
    `Key ingredients: ${mainIngredients}.`,
    'Beautifully plated on a ceramic dish, 45-degree angle, natural soft lighting,',
    'shallow depth of field, appetizing, high detail, realistic, magazine quality.',
  ].join(' ');
}
