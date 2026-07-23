import { useState } from 'react';
import type {
  DayOfWeek,
  Difficulty,
  MealSlot,
  MealTime,
  PlannerInput,
  RecipeDetail,
} from '@recipe-planner/shared';
import {
  createMealPlan,
  getRecipe,
  type MealPlanResponse,
} from './api';
import './styles.css';

const MEAL_TIME_LABEL: Record<MealTime, string> = {
  BREAKFAST: '아침',
  LUNCH: '점심',
  DINNER: '저녁',
};

const DAY_LABEL: Record<DayOfWeek, string> = {
  MON: '월요일',
  TUE: '화요일',
  WED: '수요일',
  THU: '목요일',
  FRI: '금요일',
  SAT: '토요일',
  SUN: '일요일',
};

const DIFFICULTY_OPTIONS: { value: Difficulty; label: string }[] = [
  { value: 'EASY', label: '쉬움' },
  { value: 'MEDIUM', label: '보통' },
  { value: 'HARD', label: '어려움' },
];

// "닭가슴살, 브로콜리" → ["닭가슴살","브로콜리"]
function splitList(raw: string): string[] {
  return raw
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

export default function App() {
  const [preferred, setPreferred] = useState('');
  const [excluded, setExcluded] = useState('');
  const [servings, setServings] = useState(2);
  const [difficulty, setDifficulty] = useState<Difficulty>('EASY');
  const [cuisine, setCuisine] = useState('');

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [plan, setPlan] = useState<MealPlanResponse | null>(null);

  const preferredList = splitList(preferred);
  const canSubmit = preferredList.length > 0 && !loading;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    const input: PlannerInput = {
      preferredIngredients: preferredList,
      excludedIngredients: splitList(excluded),
      servings,
      difficulty,
      preferredCuisine: splitList(cuisine),
    };
    try {
      const res = await createMealPlan(input);
      setPlan(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : '알 수 없는 오류');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="container">
      <h1>🍽️ 레시피 플래너</h1>
      <p className="subtitle">
        선호 재료와 조건을 입력하면 일주일치 식단표를 만들어 드려요.
      </p>

      <form className="card" onSubmit={handleSubmit}>
        <div className="form-grid">
          <div className="field full">
            <label>
              선호 식재료 <span className="req">*</span>{' '}
              <span className="hint">쉼표로 구분 (예: 닭가슴살, 브로콜리)</span>
            </label>
            <input
              type="text"
              value={preferred}
              onChange={(e) => setPreferred(e.target.value)}
              placeholder="닭가슴살, 브로콜리, 현미"
            />
          </div>

          <div className="field full">
            <label>
              제외 식재료 <span className="opt">(선택)</span>
            </label>
            <input
              type="text"
              value={excluded}
              onChange={(e) => setExcluded(e.target.value)}
              placeholder="돼지고기, 오이"
            />
          </div>

          <div className="field">
            <label>
              인원 수 <span className="servings-val">{servings}명</span>
            </label>
            <input
              type="range"
              min={1}
              max={8}
              value={servings}
              onChange={(e) => setServings(Number(e.target.value))}
            />
          </div>

          <div className="field">
            <label>
              요리 난이도 <span className="req">*</span>
            </label>
            <select
              value={difficulty}
              onChange={(e) => setDifficulty(e.target.value as Difficulty)}
            >
              {DIFFICULTY_OPTIONS.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
          </div>

          <div className="field full">
            <label>
              선호 음식 종류 <span className="opt">(선택)</span>{' '}
              <span className="hint">쉼표로 구분 (예: 한식, 일식)</span>
            </label>
            <input
              type="text"
              value={cuisine}
              onChange={(e) => setCuisine(e.target.value)}
              placeholder="한식, 양식"
            />
          </div>
        </div>

        <button className="btn" type="submit" disabled={!canSubmit}>
          {loading ? '식단 생성 중… (10~20초)' : '주간 식단표 생성'}
        </button>

        {error && <div className="error">{error}</div>}
      </form>

      {plan?.planData && <WeeklyPlanView plan={plan} />}
    </div>
  );
}

// 어떤 끼니의 레시피를 보고 있는지
interface RecipeView {
  day: DayOfWeek;
  mealTime: MealTime;
  loading: boolean;
  error: string | null;
  detail: RecipeDetail | null;
}

function WeeklyPlanView({ plan }: { plan: MealPlanResponse }) {
  const [view, setView] = useState<RecipeView | null>(null);

  async function openRecipe(day: DayOfWeek, mealTime: MealTime) {
    setView({ day, mealTime, loading: true, error: null, detail: null });
    try {
      const res = await getRecipe(plan.id, day, mealTime);
      setView({
        day,
        mealTime,
        loading: false,
        error: null,
        detail: res.recipeData,
      });
    } catch (err) {
      setView({
        day,
        mealTime,
        loading: false,
        error: err instanceof Error ? err.message : '알 수 없는 오류',
        detail: null,
      });
    }
  }

  return (
    <section className="plan">
      <h2>주간 식단표 · {plan.servings}인분</h2>
      <p className="hint">끼니를 클릭하면 상세 레시피를 볼 수 있어요.</p>
      <div className="week">
        {plan.planData!.map((day) => (
          <div className="day" key={day.day}>
            <div className="day-head">{DAY_LABEL[day.day]}</div>
            <Meal
              time="아침"
              slot={day.breakfast}
              onClick={() => openRecipe(day.day, 'BREAKFAST')}
            />
            <Meal
              time="점심"
              slot={day.lunch}
              onClick={() => openRecipe(day.day, 'LUNCH')}
            />
            <Meal
              time="저녁"
              slot={day.dinner}
              onClick={() => openRecipe(day.day, 'DINNER')}
            />
          </div>
        ))}
      </div>

      {view && <RecipeModal view={view} onClose={() => setView(null)} />}
    </section>
  );
}

function Meal({
  time,
  slot,
  onClick,
}: {
  time: string;
  slot: MealSlot;
  onClick: () => void;
}) {
  return (
    <button type="button" className="meal" onClick={onClick}>
      <div className="meal-time">{time}</div>
      <p className="meal-name">{slot.name}</p>
      <div className="meal-meta">
        {slot.calories}kcal · {slot.cookTimeMin}분
      </div>
    </button>
  );
}

function RecipeModal({
  view,
  onClose,
}: {
  view: RecipeView;
  onClose: () => void;
}) {
  const { day, mealTime, loading, error, detail } = view;
  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <span>
            {DAY_LABEL[day]} {MEAL_TIME_LABEL[mealTime]}
          </span>
          <button type="button" className="modal-close" onClick={onClose}>
            ✕
          </button>
        </div>

        {loading && (
          <p className="modal-status">레시피 생성 중… (처음이면 5~10초)</p>
        )}
        {error && <p className="modal-status error">{error}</p>}

        {detail && (
          <div className="recipe">
            <h3>{detail.menuName}</h3>
            <p className="recipe-meta">
              {detail.servings}인분 · 약 {detail.cookTimeMin}분
            </p>

            <h4>재료</h4>
            <ul className="ingredients">
              {detail.ingredients.map((ing, i) => (
                <li key={i}>
                  <span>{ing.name}</span>
                  <span className="amount">
                    {ing.amount}
                    {ing.unit}
                  </span>
                </li>
              ))}
            </ul>

            <h4>조리 순서</h4>
            <ol className="steps">
              {detail.steps.map((s) => (
                <li key={s.order}>{s.instruction}</li>
              ))}
            </ol>

            {detail.tips.length > 0 && (
              <>
                <h4>조리 팁</h4>
                <ul className="tips">
                  {detail.tips.map((t, i) => (
                    <li key={i}>{t}</li>
                  ))}
                </ul>
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
