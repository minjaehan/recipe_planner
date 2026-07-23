import {
  BedrockRuntimeClient,
  InvokeModelCommand,
} from '@aws-sdk/client-bedrock-runtime';
import type { RecipeDetail } from '@recipe-planner/shared';

let client: BedrockRuntimeClient | null = null;
function bedrock(): BedrockRuntimeClient {
  if (!client) {
    const region =
      process.env.BEDROCK_REGION || process.env.AWS_REGION || 'us-east-1';
    client = new BedrockRuntimeClient({ region });
  }
  return client;
}

function modelId(): string {
  return process.env.BEDROCK_IMAGE_MODEL || 'amazon.nova-canvas-v1:0';
}

/**
 * 상세 레시피 → 전문 음식 사진 이미지 (base64 data URL).
 *
 * Nova Canvas / Titan Image Generator 는 요청·응답 형식이 동일하다:
 *   req  { taskType:'TEXT_IMAGE', textToImageParams, imageGenerationConfig }
 *   resp { images: [<base64>] }
 */
export async function generateDishImage(recipe: RecipeDetail): Promise<string> {
  const body = {
    taskType: 'TEXT_IMAGE',
    textToImageParams: {
      text: buildImagePrompt(recipe),
      negativeText:
        'text, watermark, logo, blurry, low quality, deformed, extra utensils, hands, people',
    },
    imageGenerationConfig: {
      numberOfImages: 1,
      width: 1024,
      height: 1024,
      cfgScale: 7.5,
      seed: Math.floor(Math.random() * 858993459),
    },
  };

  const res = await bedrock().send(
    new InvokeModelCommand({
      modelId: modelId(),
      contentType: 'application/json',
      accept: 'application/json',
      body: JSON.stringify(body),
    }),
  );
  const decoded = JSON.parse(Buffer.from(res.body).toString('utf-8'));
  const base64: string | undefined = decoded?.images?.[0];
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
