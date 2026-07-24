import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { ImageAiResponse, RecipeDetail } from '@recipe-planner/shared';
import { LambdaInvoker } from './lambda-invoker.service';

/**
 * 요리 이미지 전담 서비스.
 *
 * 시그니처 유지, 내부는 이미지 AI Lambda(Gemini) invoke.
 * ※ 이미지는 저장하지 않고 base64 data URL 을 그대로 반환.
 */
@Injectable()
export class ImageAiService {
  constructor(
    private readonly invoker: LambdaInvoker,
    private readonly config: ConfigService,
  ) {}

  private imageFn(): string {
    return (
      this.config.get<string>('LAMBDA_IMAGE_FN') ?? 'recipe-planner-image-ai'
    );
  }

  async generateDishImage(recipe: RecipeDetail): Promise<string> {
    const res = await this.invoker.invoke<ImageAiResponse>(this.imageFn(), {
      recipe,
    });
    return res.image;
  }
}
