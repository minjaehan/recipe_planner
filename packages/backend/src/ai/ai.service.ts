import {
  Injectable,
  InternalServerErrorException,
  Logger,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { GoogleGenAI } from '@google/genai';
import type {
  ChatMessage,
  Difficulty,
  NutritionReport,
  PlannerInput,
  RecipeDetail,
  ShoppingList,
  WeeklyPlan,
} from '@recipe-planner/shared';
import {
  NUTRITION_REPORT_SCHEMA,
  RECIPE_DETAIL_SCHEMA,
  SHOPPING_LIST_SCHEMA,
  WEEKLY_PLAN_SCHEMA,
} from './gemini.schemas';

/** 상세 레시피 생성에 필요한 컨텍스트 */
export interface RecipeGenParams {
  menuName: string;
  servings: number;
  difficulty: Difficulty;
  excludedIngredients?: string[];
}

/** 장보기 리스트 생성에 필요한 컨텍스트 */
export interface ShoppingGenParams {
  planData: WeeklyPlan;
  servings: number;
  excludedIngredients?: string[];
}

/** 챗봇 호출에 필요한 컨텍스트 */
export interface ChatGenParams {
  message: string;
  history: ChatMessage[];
  planData: WeeklyPlan | null;
  recipeSummaries: string[]; // 생성된 상세 레시피 요약들
}

/**
 * AI 호출 전담 서비스.
 *
 * 단계 1: 여기서 Gemini를 직접 호출한다.
 * 단계 2: 이 클래스의 "시그니처는 그대로 두고" 내부만 Lambda invoke 로 교체한다.
 * → 컨트롤러/DB 코드는 건드리지 않는다.
 */
@Injectable()
export class AiService {
  private readonly logger = new Logger(AiService.name);
  private readonly genai: GoogleGenAI;
  // 항상 최신 flash 모델을 가리키는 alias (특정 버전 deprecation 회피)
  private readonly model = 'gemini-flash-latest';

  constructor(config: ConfigService) {
    const apiKey = config.get<string>('GEMINI_API_KEY');
    if (!apiKey) {
      this.logger.warn('GEMINI_API_KEY 가 비어 있습니다. AI 호출이 실패합니다.');
    }
    this.genai = new GoogleGenAI({ apiKey: apiKey ?? '' });
  }

  async generateMealPlan(input: PlannerInput): Promise<WeeklyPlan> {
    const prompt = this.buildMealPlanPrompt(input);

    let raw: string;
    try {
      const res = await this.genai.models.generateContent({
        model: this.model,
        contents: prompt,
        config: {
          responseMimeType: 'application/json',
          responseSchema: WEEKLY_PLAN_SCHEMA,
          temperature: 1.0,
        },
      });
      raw = res.text ?? '';
    } catch (err) {
      this.logger.error('Gemini 식단 생성 호출 실패', err as Error);
      throw new InternalServerErrorException('AI 식단 생성에 실패했습니다.');
    }

    return this.parseWeeklyPlan(raw);
  }

  async generateRecipe(params: RecipeGenParams): Promise<RecipeDetail> {
    const prompt = this.buildRecipePrompt(params);

    let raw: string;
    try {
      const res = await this.genai.models.generateContent({
        model: this.model,
        contents: prompt,
        config: {
          responseMimeType: 'application/json',
          responseSchema: RECIPE_DETAIL_SCHEMA,
          temperature: 0.7,
        },
      });
      raw = res.text ?? '';
    } catch (err) {
      this.logger.error('Gemini 레시피 생성 호출 실패', err as Error);
      throw new InternalServerErrorException('AI 레시피 생성에 실패했습니다.');
    }

    let parsed: RecipeDetail;
    try {
      parsed = JSON.parse(raw) as RecipeDetail;
    } catch {
      this.logger.error(`레시피 JSON 파싱 실패: ${raw.slice(0, 500)}`);
      throw new InternalServerErrorException('AI 응답 형식이 올바르지 않습니다.');
    }

    if (
      !parsed?.menuName ||
      !Array.isArray(parsed.ingredients) ||
      parsed.ingredients.length === 0 ||
      !Array.isArray(parsed.steps) ||
      parsed.steps.length === 0
    ) {
      this.logger.error('RecipeDetail 검증 실패: 재료/단계 누락');
      throw new InternalServerErrorException('AI 레시피 결과가 불완전합니다.');
    }

    // 인원수는 요청값으로 강제 (AI가 다르게 넣는 경우 방지), tips 는 배열 보장
    parsed.servings = params.servings;
    if (!Array.isArray(parsed.tips)) parsed.tips = [];
    return parsed;
  }

  private buildRecipePrompt(params: RecipeGenParams): string {
    const { menuName, servings, difficulty, excludedIngredients } = params;

    const difficultyLabel = {
      EASY: '쉬움(간단한 조리, 재료·단계 최소)',
      MEDIUM: '보통',
      HARD: '어려움(복잡한 조리도 허용)',
    }[difficulty];

    const lines = [
      '당신은 한국의 가정식 요리 레시피를 쓰는 전문 요리사입니다.',
      `아래 메뉴의 상세 레시피를 ${servings}인분 기준으로 작성하세요.`,
      '',
      `- 메뉴: ${menuName}`,
      `- 인원 수: ${servings}명 (모든 재료 수량을 이 인원수에 맞춰 계산)`,
      `- 난이도: ${difficultyLabel}`,
    ];

    if (excludedIngredients && excludedIngredients.length > 0) {
      lines.push(
        `- 제외 식재료(절대 사용 금지): ${excludedIngredients.join(', ')}`,
      );
    }

    lines.push(
      '',
      '[작성 규칙]',
      `- ingredients: 재료명 + ${servings}인분 기준 수량(amount) + 단위(unit: g, ml, 개, 큰술 등).`,
      '- steps: order 는 1부터 순서대로, instruction 은 한 단계씩 구체적으로.',
      '- tips: 실패하지 않기 위한 실용적인 팁 1~3개.',
      '- cookTimeMin: 전체 예상 조리 시간(분).',
      '- 모든 텍스트는 한국어로.',
    );

    return lines.join('\n');
  }

  async generateNutritionReport(
    planData: WeeklyPlan,
  ): Promise<NutritionReport> {
    const prompt = [
      '당신은 전문 영양사입니다. 아래 일주일치 식단(1인 기준)을 분석하여 영양 보고서를 작성하세요.',
      '',
      this.weeklyPlanToText(planData),
      '',
      '[작성 규칙]',
      '- avgDailyCalories: 1인 기준 일평균 섭취 칼로리.',
      '- macroRatio: 탄수화물·단백질·지방 비율(%)이며 세 값의 합이 100이 되도록.',
      '- micronutrients: 주요 비타민·미네랄 4~8개의 권장량 대비 충족도(%).',
      '- strengths/improvements: 각 2~4개, 구체적으로.',
      '- advice: 2~3문장의 종합 건강 조언.',
      '- 모든 텍스트는 한국어로.',
    ].join('\n');

    const raw = await this.callJson(
      prompt,
      NUTRITION_REPORT_SCHEMA,
      0.5,
      '영양 분석',
    );
    let parsed: NutritionReport;
    try {
      parsed = JSON.parse(raw) as NutritionReport;
    } catch {
      this.logger.error(`영양 분석 JSON 파싱 실패: ${raw.slice(0, 500)}`);
      throw new InternalServerErrorException('AI 응답 형식이 올바르지 않습니다.');
    }
    if (!parsed?.macroRatio || !Array.isArray(parsed.micronutrients)) {
      throw new InternalServerErrorException('AI 영양 분석 결과가 불완전합니다.');
    }
    return parsed;
  }

  async generateShoppingList(
    params: ShoppingGenParams,
  ): Promise<ShoppingList> {
    const { planData, servings, excludedIngredients } = params;
    const lines = [
      `당신은 요리 재료 구매를 돕는 전문가입니다. 아래 일주일치 식단(${servings}인분)을 만드는 데`,
      '필요한 재료를 모두 계산하여 장보기 리스트를 작성하세요.',
      '',
      this.weeklyPlanToText(planData),
      '',
      '[작성 규칙]',
      `- 모든 수량은 ${servings}인분, 일주일치 총량으로 합산(totalAmount)하세요.`,
      '- 같은 재료는 하나로 합치고, category(MEAT/VEGETABLE/DAIRY/GRAIN/SEASONING/ETC)로 분류.',
      '- 각 카테고리는 항목이 있을 때만 포함.',
      '- 재료명·단위는 한국어로.',
    ];
    if (excludedIngredients && excludedIngredients.length > 0) {
      lines.push(
        `- 다음 제외 식재료는 리스트에 절대 포함하지 마세요: ${excludedIngredients.join(', ')}.`,
      );
    }

    const raw = await this.callJson(
      lines.join('\n'),
      SHOPPING_LIST_SCHEMA,
      0.4,
      '장보기 리스트',
    );
    let parsed: ShoppingList;
    try {
      parsed = JSON.parse(raw) as ShoppingList;
    } catch {
      this.logger.error(`장보기 JSON 파싱 실패: ${raw.slice(0, 500)}`);
      throw new InternalServerErrorException('AI 응답 형식이 올바르지 않습니다.');
    }
    if (!parsed?.categories || !Array.isArray(parsed.categories)) {
      throw new InternalServerErrorException('AI 장보기 결과가 불완전합니다.');
    }
    return parsed;
  }

  async chat(params: ChatGenParams): Promise<string> {
    const { message, history, planData, recipeSummaries } = params;

    const contextLines = [
      '당신은 사용자의 주간 식단과 레시피를 잘 아는 친절한 요리·영양 도우미입니다.',
      '아래 컨텍스트를 바탕으로 사용자의 질문에 한국어로 간결하고 실용적으로 답하세요.',
      '컨텍스트에 없는 내용은 일반 요리 상식으로 답하되, 모르면 모른다고 하세요.',
      '',
      '[현재 주간 식단표]',
      planData ? this.weeklyPlanToText(planData) : '아직 생성된 식단이 없습니다.',
    ];
    if (recipeSummaries.length > 0) {
      contextLines.push('', '[생성된 상세 레시피]', ...recipeSummaries);
    }

    // 대화 기록(history) + 이번 메시지를 멀티턴 contents 로 구성
    const contents = [
      ...history.map((m) => ({
        role: m.role,
        parts: [{ text: m.content }],
      })),
      { role: 'user' as const, parts: [{ text: message }] },
    ];

    try {
      const res = await this.genai.models.generateContent({
        model: this.model,
        contents,
        config: {
          systemInstruction: contextLines.join('\n'),
          temperature: 0.7,
        },
      });
      const reply = res.text ?? '';
      if (!reply.trim()) {
        throw new InternalServerErrorException('AI 응답이 비어 있습니다.');
      }
      return reply;
    } catch (err) {
      this.logger.error('Gemini 챗봇 호출 실패', err as Error);
      throw new InternalServerErrorException('AI 챗봇 응답에 실패했습니다.');
    }
  }

  /** 공통 Gemini JSON 호출 (프롬프트 + 스키마 → raw text) */
  private async callJson(
    prompt: string,
    responseSchema: object,
    temperature: number,
    label: string,
  ): Promise<string> {
    try {
      const res = await this.genai.models.generateContent({
        model: this.model,
        contents: prompt,
        config: {
          responseMimeType: 'application/json',
          responseSchema,
          temperature,
        },
      });
      return res.text ?? '';
    } catch (err) {
      this.logger.error(`Gemini ${label} 호출 실패`, err as Error);
      throw new InternalServerErrorException(`AI ${label} 생성에 실패했습니다.`);
    }
  }

  /** WeeklyPlan 을 프롬프트용 텍스트로 요약 */
  private weeklyPlanToText(planData: WeeklyPlan): string {
    const dayLabel: Record<string, string> = {
      MON: '월',
      TUE: '화',
      WED: '수',
      THU: '목',
      FRI: '금',
      SAT: '토',
      SUN: '일',
    };
    return planData
      .map(
        (d) =>
          `${dayLabel[d.day] ?? d.day}: 아침=${d.breakfast.name}(${d.breakfast.calories}kcal), ` +
          `점심=${d.lunch.name}(${d.lunch.calories}kcal), ` +
          `저녁=${d.dinner.name}(${d.dinner.calories}kcal)`,
      )
      .join('\n');
  }

  private parseWeeklyPlan(raw: string): WeeklyPlan {
    let parsed: unknown;
    try {
      parsed = JSON.parse(raw);
    } catch {
      this.logger.error(`Gemini 응답 JSON 파싱 실패: ${raw.slice(0, 500)}`);
      throw new InternalServerErrorException('AI 응답 형식이 올바르지 않습니다.');
    }

    if (!Array.isArray(parsed) || parsed.length !== 7) {
      this.logger.error(
        `WeeklyPlan 검증 실패: 배열 7개가 아님 (len=${
          Array.isArray(parsed) ? parsed.length : 'not-array'
        })`,
      );
      throw new InternalServerErrorException('AI 식단 결과가 불완전합니다.');
    }

    return parsed as WeeklyPlan;
  }

  private buildMealPlanPrompt(input: PlannerInput): string {
    const {
      preferredIngredients,
      excludedIngredients,
      servings,
      difficulty,
      preferredCuisine,
    } = input;

    const difficultyLabel = {
      EASY: '쉬움(간단한 조리, 재료·단계 최소)',
      MEDIUM: '보통',
      HARD: '어려움(복잡한 조리도 허용)',
    }[difficulty];

    const hasExcluded = !!excludedIngredients && excludedIngredients.length > 0;
    const excludedStr = hasExcluded ? excludedIngredients!.join(', ') : '';

    const lines = [
      '당신은 한국의 가정식 식단을 짜는 전문 영양사이자 요리사입니다.',
      '아래 조건에 맞춰 월요일(MON)부터 일요일(SUN)까지 7일간의 주간 식단표를 작성하세요.',
      '하루는 아침(breakfast)·점심(lunch)·저녁(dinner) 3끼이며, 총 21개 메뉴입니다.',
      '',
      '[조건]',
      `- 선호 식재료(가능한 한 적극 활용): ${preferredIngredients.join(', ')}`,
    ];

    if (hasExcluded) {
      lines.push(`- 제외 식재료: ${excludedStr}`);
    }
    lines.push(`- 인원 수: ${servings}명`);
    lines.push(`- 요리 난이도: ${difficultyLabel}`);
    if (preferredCuisine && preferredCuisine.length > 0) {
      lines.push(`- 선호 음식 종류: ${preferredCuisine.join(', ')}`);
    }

    lines.push(
      '',
      '[작성 규칙]',
      '- day 필드는 반드시 MON, TUE, WED, THU, FRI, SAT, SUN 순서로 정확히 7개.',
      '- 같은 메뉴가 일주일 내에 반복되지 않도록 다양하게 구성.',
      '- calories 는 "1인분" 기준 예상 칼로리(kcal), cookTimeMin 은 예상 조리 시간(분).',
      '- 아침은 비교적 가볍게, 점심·저녁은 그보다 든든하게 균형을 맞출 것.',
      '- 메뉴 이름은 한국어로 구체적으로(예: "소고기 미역국", "닭가슴살 샐러드").',
    );

    if (hasExcluded) {
      const parts = excludedStr.split(',').map((s) => s.trim());
      lines.push(
        '',
        '[제외 식재료 — 매우 중요, 반드시 준수]',
        `- 다음 재료는 어떤 메뉴에도 주재료·부재료·양념·육수·고명 어디에도 절대 사용하지 마세요: ${excludedStr}.`,
        `- 이 재료가 이름에 들어가거나(예: "${parts[0]}"가 제외라면 "${parts[0]}"가 들어간 모든 요리) 조리에 필수적으로 쓰이는 메뉴는 후보에서 완전히 제외하세요.`,
        '- 예: "돼지고기"가 제외라면 제육볶음·삼겹살·돈까스·순대·햄 등 돼지고기 계열 전부 금지.',
        '- 식단을 완성한 뒤, 21개 메뉴를 하나씩 다시 점검하여 제외 재료가 포함된 메뉴가 없는지 스스로 검증하고, 있으면 다른 메뉴로 교체한 최종본만 출력하세요.',
      );
    }

    return lines.join('\n');
  }
}
