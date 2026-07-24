import {
  BedrockRuntimeClient,
  ConverseCommand,
  type ContentBlock,
  type Message,
} from '@aws-sdk/client-bedrock-runtime';
import type {
  ChatGenParams,
  NutritionReport,
  PlannerInput,
  RecipeDetail,
  RecipeGenParams,
  ShoppingGenParams,
  ShoppingList,
  WeeklyPlan,
} from '@recipe-planner/shared';
import {
  NUTRITION_REPORT_TOOL_SCHEMA,
  RECIPE_DETAIL_TOOL_SCHEMA,
  SHOPPING_LIST_TOOL_SCHEMA,
  WEEKLY_PLAN_TOOL_SCHEMA,
} from './bedrock-schemas';

// Bedrock 모델 ID. 기본은 Claude 3.5 Haiku(US 교차리전 추론 프로파일) — 한국어 품질 때문에 선택.
// 필요 시 환경변수 BEDROCK_MODEL_ID 로 교체 (예: us.amazon.nova-pro-v1:0, us.anthropic.claude-3-5-sonnet-20241022-v2:0).
const MODEL_ID =
  process.env.BEDROCK_MODEL_ID ?? 'us.anthropic.claude-3-5-haiku-20241022-v1:0';

let client: BedrockRuntimeClient | null = null;
function bedrock(): BedrockRuntimeClient {
  if (!client) {
    const region = process.env.AWS_REGION ?? 'us-east-1';
    client = new BedrockRuntimeClient({ region });
  }
  return client;
}

// 구조화 호출 공통 시스템 지시.
const STRUCTURED_SYSTEM =
  '당신은 요청을 처리한 뒤 반드시 제공된 도구(tool)를 호출하여 결과를 반환합니다. ' +
  '자유 텍스트로 답하지 말고 도구 호출로만 응답하세요. 모든 텍스트 값은 한국어로 작성합니다.';

/**
 * Bedrock Converse + tool-use 로 구조화 JSON 을 강제한다. (Gemini responseSchema 대체)
 * tool 의 inputSchema 를 원하는 JSON 스키마로 주고 그 tool 을 호출하도록 강제 →
 * 모델의 toolUse.input 이 곧 파싱된 객체.
 */
async function callStructured<T>(
  userPrompt: string,
  toolName: string,
  schema: object,
  temperature: number,
): Promise<T> {
  const res = await bedrock().send(
    new ConverseCommand({
      modelId: MODEL_ID,
      system: [{ text: STRUCTURED_SYSTEM }],
      messages: [{ role: 'user', content: [{ text: userPrompt }] }],
      inferenceConfig: { temperature, maxTokens: 4096 },
      toolConfig: {
        tools: [
          {
            toolSpec: {
              name: toolName,
              description: '요청 결과를 이 도구로 반환하세요.',
              // schema 는 표준 JSON Schema 객체. SDK 의 DocumentType(재귀 유니온)으로 캐스팅.
              // eslint-disable-next-line @typescript-eslint/no-explicit-any
              inputSchema: { json: schema as any },
            },
          },
        ],
        toolChoice: { tool: { name: toolName } },
      },
    }),
  );

  const blocks: ContentBlock[] = res.output?.message?.content ?? [];
  const toolUse = blocks.find((b) => 'toolUse' in b && b.toolUse)?.toolUse;
  if (toolUse?.input !== undefined) {
    return toolUse.input as T;
  }
  // 폴백: 도구를 안 쓰고 텍스트로 JSON 을 뱉은 경우 파싱 시도.
  const text = blocks.find((b) => 'text' in b && b.text)?.text ?? '';
  const jsonStr = text.slice(text.indexOf('{') >= 0 ? text.indexOf('{') : 0);
  try {
    return JSON.parse(jsonStr) as T;
  } catch {
    throw new Error('AI 응답 형식이 올바르지 않습니다.');
  }
}

/** WeeklyPlan 을 프롬프트용 텍스트로 요약 */
function weeklyPlanToText(planData: WeeklyPlan): string {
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

const DIFFICULTY_LABEL = {
  EASY: '쉬움(간단한 조리, 재료·단계 최소)',
  MEDIUM: '보통',
  HARD: '어려움(복잡한 조리도 허용)',
};

// ===== ② 주간 식단표 =====
export async function generateMealPlan(input: PlannerInput): Promise<WeeklyPlan> {
  const wrapped = await callStructured<{ days?: WeeklyPlan }>(
    buildMealPlanPrompt(input),
    'submit_weekly_plan',
    WEEKLY_PLAN_TOOL_SCHEMA,
    1.0,
  );
  const parsed = wrapped?.days;
  if (!Array.isArray(parsed) || parsed.length !== 7) {
    throw new Error('AI 식단 결과가 불완전합니다.');
  }
  return parsed;
}

function buildMealPlanPrompt(input: PlannerInput): string {
  const {
    preferredIngredients,
    excludedIngredients,
    servings,
    difficulty,
    preferredCuisine,
  } = input;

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
  lines.push(`- 요리 난이도: ${DIFFICULTY_LABEL[difficulty]}`);
  if (preferredCuisine && preferredCuisine.length > 0) {
    lines.push(`- 선호 음식 종류: ${preferredCuisine.join(', ')}`);
  }

  lines.push(
    '',
    '[작성 규칙]',
    '- days 배열은 반드시 MON, TUE, WED, THU, FRI, SAT, SUN 순서로 정확히 7개.',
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

// ===== ③ 상세 레시피 =====
export async function generateRecipe(
  params: RecipeGenParams,
): Promise<RecipeDetail> {
  const parsed = await callStructured<RecipeDetail>(
    buildRecipePrompt(params),
    'submit_recipe',
    RECIPE_DETAIL_TOOL_SCHEMA,
    0.7,
  );
  if (
    !parsed?.menuName ||
    !Array.isArray(parsed.ingredients) ||
    parsed.ingredients.length === 0 ||
    !Array.isArray(parsed.steps) ||
    parsed.steps.length === 0
  ) {
    throw new Error('AI 레시피 결과가 불완전합니다.');
  }
  parsed.servings = params.servings;
  if (!Array.isArray(parsed.tips)) parsed.tips = [];
  return parsed;
}

function buildRecipePrompt(params: RecipeGenParams): string {
  const { menuName, servings, difficulty, excludedIngredients } = params;
  const lines = [
    '당신은 한국의 가정식 요리 레시피를 쓰는 전문 요리사입니다.',
    `아래 메뉴의 상세 레시피를 ${servings}인분 기준으로 작성하세요.`,
    '',
    `- 메뉴: ${menuName}`,
    `- 인원 수: ${servings}명 (모든 재료 수량을 이 인원수에 맞춰 계산)`,
    `- 난이도: ${DIFFICULTY_LABEL[difficulty]}`,
  ];
  if (excludedIngredients && excludedIngredients.length > 0) {
    lines.push(`- 제외 식재료(절대 사용 금지): ${excludedIngredients.join(', ')}`);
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

// ===== ⑤ 영양 분석 =====
export async function generateNutritionReport(
  planData: WeeklyPlan,
): Promise<NutritionReport> {
  const prompt = [
    '당신은 전문 영양사입니다. 아래 일주일치 식단(1인 기준)을 분석하여 영양 보고서를 작성하세요.',
    '',
    weeklyPlanToText(planData),
    '',
    '[작성 규칙]',
    '- avgDailyCalories: 1인 기준 일평균 섭취 칼로리.',
    '- macroRatio: 탄수화물·단백질·지방 비율(%)이며 세 값의 합이 100이 되도록.',
    '- micronutrients: 주요 비타민·미네랄 4~8개의 권장량 대비 충족도(%).',
    '- strengths/improvements: 각 2~4개, 구체적으로.',
    '- advice: 2~3문장의 종합 건강 조언.',
    '- 모든 텍스트는 한국어로.',
  ].join('\n');

  const parsed = await callStructured<NutritionReport>(
    prompt,
    'submit_nutrition_report',
    NUTRITION_REPORT_TOOL_SCHEMA,
    0.5,
  );
  if (!parsed?.macroRatio || !Array.isArray(parsed.micronutrients)) {
    throw new Error('AI 영양 분석 결과가 불완전합니다.');
  }
  return parsed;
}

// ===== ⑥ 장보기 리스트 =====
export async function generateShoppingList(
  params: ShoppingGenParams,
): Promise<ShoppingList> {
  const { planData, servings, excludedIngredients } = params;
  const lines = [
    `당신은 요리 재료 구매를 돕는 전문가입니다. 아래 일주일치 식단(${servings}인분)을 만드는 데`,
    '필요한 재료를 모두 계산하여 장보기 리스트를 작성하세요.',
    '',
    weeklyPlanToText(planData),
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

  const parsed = await callStructured<ShoppingList>(
    lines.join('\n'),
    'submit_shopping_list',
    SHOPPING_LIST_TOOL_SCHEMA,
    0.4,
  );
  if (!parsed?.categories || !Array.isArray(parsed.categories)) {
    throw new Error('AI 장보기 결과가 불완전합니다.');
  }
  return parsed;
}

// ===== ⑦ 챗봇 =====
export async function chat(params: ChatGenParams): Promise<string> {
  const { message, history, planData, recipeSummaries } = params;

  const contextLines = [
    '당신은 사용자의 주간 식단과 레시피를 잘 아는 친절한 요리·영양 도우미입니다.',
    '아래 컨텍스트를 바탕으로 사용자의 질문에 한국어로 간결하고 실용적으로 답하세요.',
    '컨텍스트에 없는 내용은 일반 요리 상식으로 답하되, 모르면 모른다고 하세요.',
    '',
    '[현재 주간 식단표]',
    planData ? weeklyPlanToText(planData) : '아직 생성된 식단이 없습니다.',
  ];
  if (recipeSummaries.length > 0) {
    contextLines.push('', '[생성된 상세 레시피]', ...recipeSummaries);
  }

  // Converse 는 role 이 user|assistant 만 허용 → Gemini 의 'model' 을 'assistant' 로 매핑.
  const messages: Message[] = [
    ...history.map(
      (m): Message => ({
        role: m.role === 'model' ? 'assistant' : 'user',
        content: [{ text: m.content }],
      }),
    ),
    { role: 'user', content: [{ text: message }] },
  ];

  const res = await bedrock().send(
    new ConverseCommand({
      modelId: MODEL_ID,
      system: [{ text: contextLines.join('\n') }],
      messages,
      inferenceConfig: { temperature: 0.7, maxTokens: 1024 },
    }),
  );

  const reply =
    res.output?.message?.content?.find((b) => 'text' in b && b.text)?.text ?? '';
  if (!reply.trim()) throw new Error('AI 응답이 비어 있습니다.');
  return reply;
}
