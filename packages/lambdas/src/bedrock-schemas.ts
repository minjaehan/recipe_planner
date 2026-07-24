// Bedrock Converse tool-use 용 표준 JSON Schema.
// Gemini 의 responseSchema(gemini-schemas.ts) 를 대체한다.
//  - Gemini 전용 표기 제거: Type enum → 문자열, minItems/maxItems 는 숫자, propertyOrdering 제거.
//  - tool 입력은 반드시 최상위가 object → 최상위가 배열인 WeeklyPlan 은 { days: [...] } 로 래핑.
// shared/types.ts 의 타입들과 1:1 대응.

const MEAL_SLOT = {
  type: 'object',
  properties: {
    name: { type: 'string', description: '메뉴 이름' },
    calories: { type: 'integer', description: '1인분 기준 예상 칼로리(kcal)' },
    cookTimeMin: { type: 'integer', description: '예상 조리 시간(분)' },
  },
  required: ['name', 'calories', 'cookTimeMin'],
} as const;

// WeeklyPlan(= DayPlan[7]) 을 { days: DayPlan[] } 로 래핑.
export const WEEKLY_PLAN_TOOL_SCHEMA = {
  type: 'object',
  properties: {
    days: {
      type: 'array',
      description: 'MON~SUN 정확히 7일',
      minItems: 7,
      maxItems: 7,
      items: {
        type: 'object',
        properties: {
          day: {
            type: 'string',
            enum: ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN'],
            description: '요일',
          },
          breakfast: MEAL_SLOT,
          lunch: MEAL_SLOT,
          dinner: MEAL_SLOT,
        },
        required: ['day', 'breakfast', 'lunch', 'dinner'],
      },
    },
  },
  required: ['days'],
} as const;

export const RECIPE_DETAIL_TOOL_SCHEMA = {
  type: 'object',
  properties: {
    menuName: { type: 'string', description: '메뉴 이름' },
    servings: { type: 'integer', description: '이 레시피가 기준으로 하는 인원 수' },
    ingredients: {
      type: 'array',
      description: '인원수가 반영된 재료 목록',
      items: {
        type: 'object',
        properties: {
          name: { type: 'string' },
          amount: { type: 'number', description: '수량 (인원수 반영)' },
          unit: { type: 'string', description: 'g, ml, 개, 큰술, 작은술 등' },
        },
        required: ['name', 'amount', 'unit'],
      },
    },
    steps: {
      type: 'array',
      description: '단계별 조리법',
      items: {
        type: 'object',
        properties: {
          order: { type: 'integer', description: '1부터 시작하는 단계 번호' },
          instruction: { type: 'string', description: '해당 단계 설명' },
        },
        required: ['order', 'instruction'],
      },
    },
    tips: {
      type: 'array',
      description: '조리 팁 (0개 이상)',
      items: { type: 'string' },
    },
    cookTimeMin: { type: 'integer', description: '예상 조리 시간(분)' },
  },
  required: ['menuName', 'servings', 'ingredients', 'steps', 'tips', 'cookTimeMin'],
} as const;

export const NUTRITION_REPORT_TOOL_SCHEMA = {
  type: 'object',
  properties: {
    avgDailyCalories: {
      type: 'integer',
      description: '1인 기준 일평균 섭취 칼로리(kcal)',
    },
    macroRatio: {
      type: 'object',
      description: '탄수화물·단백질·지방 비율(합계 100)',
      properties: {
        carbsPct: { type: 'integer' },
        proteinPct: { type: 'integer' },
        fatPct: { type: 'integer' },
      },
      required: ['carbsPct', 'proteinPct', 'fatPct'],
    },
    micronutrients: {
      type: 'array',
      description: '주요 비타민·미네랄 충족도 (4~8개)',
      items: {
        type: 'object',
        properties: {
          name: { type: 'string', description: '예: 비타민 C, 칼슘' },
          adequacyPct: { type: 'integer', description: '권장량 대비 충족도(%)' },
        },
        required: ['name', 'adequacyPct'],
      },
    },
    strengths: {
      type: 'array',
      description: '식단의 강점 (2~4개)',
      items: { type: 'string' },
    },
    improvements: {
      type: 'array',
      description: '개선점 (2~4개)',
      items: { type: 'string' },
    },
    advice: { type: 'string', description: '종합 건강 조언 (2~3문장)' },
  },
  required: [
    'avgDailyCalories',
    'macroRatio',
    'micronutrients',
    'strengths',
    'improvements',
    'advice',
  ],
} as const;

export const SHOPPING_LIST_TOOL_SCHEMA = {
  type: 'object',
  properties: {
    categories: {
      type: 'array',
      description: '카테고리별 장보기 항목',
      items: {
        type: 'object',
        properties: {
          category: {
            type: 'string',
            enum: ['MEAT', 'VEGETABLE', 'DAIRY', 'GRAIN', 'SEASONING', 'ETC'],
          },
          items: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                name: { type: 'string' },
                totalAmount: { type: 'number', description: '일주일치 합산 수량' },
                unit: { type: 'string' },
              },
              required: ['name', 'totalAmount', 'unit'],
            },
          },
        },
        required: ['category', 'items'],
      },
    },
  },
  required: ['categories'],
} as const;
