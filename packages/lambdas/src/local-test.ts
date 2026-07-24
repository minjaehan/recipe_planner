/**
 * Lambda 함수 로컬 단독 테스트 (AWS 불필요, 텍스트는 GEMINI_API_KEY 만 있으면 됨).
 * 실행: npm run test:local -w @recipe-planner/lambdas
 * (모노레포 루트 .env 를 읽도록 GEMINI_API_KEY 등을 환경에 넣고 실행)
 */
import { handler as textHandler } from './text-handler';
import { handler as imageHandler } from './image-handler';
import type { RecipeDetail } from '@recipe-planner/shared';

function loadEnvFromRoot() {
  // 루트 .env 를 간단 파싱해 process.env 에 주입 (dotenv 없이)
  const fs = require('fs') as typeof import('fs');
  const path = require('path') as typeof import('path');
  const envPath = path.resolve(__dirname, '../../../.env');
  if (!fs.existsSync(envPath)) return;
  for (const line of fs.readFileSync(envPath, 'utf-8').split('\n')) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2].trim();
  }
}

async function main() {
  loadEnvFromRoot();
  const only = process.argv[2]; // 예: mealPlan | recipe | nutrition | shopping | chat | image

  const plan = await run('mealPlan (식단)', only, 'mealPlan', () =>
    textHandler({
      action: 'mealPlan',
      input: {
        preferredIngredients: ['닭가슴살', '두부'],
        excludedIngredients: ['돼지고기'],
        servings: 2,
        difficulty: 'EASY',
        preferredCuisine: ['한식'],
      },
    }),
  );

  await run('recipe (레시피)', only, 'recipe', () =>
    textHandler({
      action: 'recipe',
      params: {
        menuName: '두부김치',
        servings: 2,
        difficulty: 'EASY',
        excludedIngredients: ['돼지고기'],
      },
    }),
  );

  if (plan) {
    await run('nutrition (영양)', only, 'nutrition', () =>
      textHandler({ action: 'nutrition', planData: plan as never }),
    );
    await run('shopping (장보기)', only, 'shopping', () =>
      textHandler({
        action: 'shopping',
        params: { planData: plan as never, servings: 2 },
      }),
    );
    await run('chat (챗봇)', only, 'chat', () =>
      textHandler({
        action: 'chat',
        params: {
          message: '월요일 저녁 뭐야?',
          history: [],
          planData: plan as never,
          recipeSummaries: [],
        },
      }),
    );
  }

  await run('image (이미지, GEMINI_API_KEY 필요)', only, 'image', () =>
    imageHandler({
      recipe: {
        menuName: '두부김치',
        servings: 2,
        ingredients: [{ name: '두부', amount: 1, unit: '모' }],
        steps: [{ order: 1, instruction: '두부를 부친다' }],
        tips: [],
        cookTimeMin: 15,
      } as RecipeDetail,
    }),
  );
}

async function run<T>(
  label: string,
  only: string | undefined,
  key: string,
  fn: () => Promise<T>,
): Promise<T | null> {
  if (only && only !== key) return null;
  process.stdout.write(`\n▶ ${label} ... `);
  try {
    const out = await fn();
    const preview = JSON.stringify(out).slice(0, 160);
    console.log('OK\n  ' + preview + (preview.length >= 160 ? ' …' : ''));
    return out;
  } catch (err) {
    console.log('FAIL\n  ' + (err instanceof Error ? err.message : String(err)));
    return null;
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
