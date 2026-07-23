import {
  Injectable,
  InternalServerErrorException,
  Logger,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  BedrockRuntimeClient,
  InvokeModelCommand,
} from '@aws-sdk/client-bedrock-runtime';
import type { RecipeDetail } from '@recipe-planner/shared';

/**
 * 요리 이미지 생성 전담 (Bedrock).
 *
 * 단계 1: 로컬 NestJS 에서 Bedrock 직접 호출.
 * 단계 2: 시그니처 유지, 내부만 이미지 Lambda invoke 로 교체.
 * ※ 이미지는 저장하지 않고 base64 data URL 로 바로 반환.
 *
 * Nova Canvas / Titan Image Generator 는 요청·응답 형식이 동일하다:
 *   req  { taskType:'TEXT_IMAGE', textToImageParams, imageGenerationConfig }
 *   resp { images: [<base64>] }
 */
@Injectable()
export class BedrockService {
  private readonly logger = new Logger(BedrockService.name);
  private readonly client: BedrockRuntimeClient;
  private readonly modelId: string;

  constructor(config: ConfigService) {
    const region =
      config.get<string>('BEDROCK_REGION') ??
      config.get<string>('AWS_REGION') ??
      'us-east-1';
    this.modelId =
      config.get<string>('BEDROCK_IMAGE_MODEL') ?? 'amazon.nova-canvas-v1:0';
    // 자격증명은 기본 제공자 체인 사용 (env / ~/.aws / SSO / EC2 role)
    this.client = new BedrockRuntimeClient({ region });
  }

  /** 상세 레시피 → 전문 음식 사진 스타일 이미지 (data URL) */
  async generateDishImage(recipe: RecipeDetail): Promise<string> {
    const prompt = this.buildImagePrompt(recipe);

    const body = {
      taskType: 'TEXT_IMAGE',
      textToImageParams: {
        text: prompt,
        negativeText:
          'text, watermark, logo, blurry, low quality, deformed, extra utensils, hands, people',
      },
      imageGenerationConfig: {
        numberOfImages: 1,
        width: 1024,
        height: 1024,
        cfgScale: 7.5,
        // seed 는 0~858993459 범위 정수
        seed: Math.floor(Math.random() * 858993459),
      },
    };

    let base64: string | undefined;
    try {
      const res = await this.client.send(
        new InvokeModelCommand({
          modelId: this.modelId,
          contentType: 'application/json',
          accept: 'application/json',
          body: JSON.stringify(body),
        }),
      );
      const decoded = JSON.parse(Buffer.from(res.body).toString('utf-8'));
      base64 = decoded?.images?.[0];
    } catch (err) {
      this.logger.error(
        `Bedrock 이미지 생성 실패 (model=${this.modelId})`,
        err as Error,
      );
      throw new InternalServerErrorException(
        'AI 이미지 생성에 실패했습니다. (Bedrock 자격증명/모델 액세스를 확인하세요)',
      );
    }

    if (!base64) {
      throw new InternalServerErrorException('AI 이미지 결과가 비어 있습니다.');
    }
    return `data:image/png;base64,${base64}`;
  }

  private buildImagePrompt(recipe: RecipeDetail): string {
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
}
