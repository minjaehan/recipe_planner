import { useEffect, useRef, useState } from 'react';
import type {
  ChatMessage,
  DayOfWeek,
  Difficulty,
  MealSlot,
  MealTime,
  NutritionReport,
  PlannerInput,
  RecipeDetail,
  ShoppingCategory,
  ShoppingList,
} from '@recipe-planner/shared';
import {
  createMealPlan,
  generateRecipeImage,
  getNutrition,
  getRecipe,
  getShoppingList,
  sendChat,
  type MealPlanResponse,
} from './api';
import './styles.css';

const MEAL_TIME_LABEL: Record<MealTime, string> = {
  BREAKFAST: '아침',
  LUNCH: '점심',
  DINNER: '저녁',
};

const CATEGORY_LABEL: Record<ShoppingCategory, string> = {
  MEAT: '육류',
  VEGETABLE: '채소',
  DAIRY: '유제품',
  GRAIN: '곡물',
  SEASONING: '양념',
  ETC: '기타',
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
  recipeId: string | null;
}

function WeeklyPlanView({ plan }: { plan: MealPlanResponse }) {
  const [view, setView] = useState<RecipeView | null>(null);

  async function openRecipe(day: DayOfWeek, mealTime: MealTime) {
    setView({
      day,
      mealTime,
      loading: true,
      error: null,
      detail: null,
      recipeId: null,
    });
    try {
      const res = await getRecipe(plan.id, day, mealTime);
      setView({
        day,
        mealTime,
        loading: false,
        error: null,
        detail: res.recipeData,
        recipeId: res.id,
      });
    } catch (err) {
      setView({
        day,
        mealTime,
        loading: false,
        error: err instanceof Error ? err.message : '알 수 없는 오류',
        detail: null,
        recipeId: null,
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

      {view && (
        <RecipeModal
          view={view}
          planId={plan.id}
          onClose={() => setView(null)}
        />
      )}

      <AnalysisSection planId={plan.id} />
      <ChatPanel planId={plan.id} />
    </section>
  );
}

// ⑦ 챗봇
function ChatPanel({ planId }: { planId: string }) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight });
  }, [messages, sending]);

  async function send(e: React.FormEvent) {
    e.preventDefault();
    const text = input.trim();
    if (!text || sending) return;

    const history = messages;
    setMessages([...history, { role: 'user', content: text }]);
    setInput('');
    setError(null);
    setSending(true);
    try {
      const { reply } = await sendChat(planId, text, history);
      setMessages((prev) => [...prev, { role: 'model', content: reply }]);
    } catch (err) {
      setError(err instanceof Error ? err.message : '알 수 없는 오류');
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="chat card">
      <h3>💬 식단 도우미</h3>
      <p className="hint">현재 식단표와 레시피에 대해 무엇이든 물어보세요.</p>
      <div className="chat-log" ref={listRef}>
        {messages.length === 0 && !sending && (
          <p className="chat-empty">
            예: "월요일 저녁 칼로리 알려줘", "닭가슴살 요리 팁 있어?"
          </p>
        )}
        {messages.map((m, i) => (
          <div key={i} className={`bubble ${m.role}`}>
            {m.content}
          </div>
        ))}
        {sending && <div className="bubble model typing">…</div>}
      </div>
      {error && <div className="error">{error}</div>}
      <form className="chat-input" onSubmit={send}>
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="메시지를 입력하세요"
          disabled={sending}
        />
        <button type="submit" className="btn" disabled={sending || !input.trim()}>
          전송
        </button>
      </form>
    </div>
  );
}

// ⑤ 영양 분석 · ⑥ 장보기 리스트
function AnalysisSection({ planId }: { planId: string }) {
  const [nutrition, setNutrition] = useState<NutritionReport | null>(null);
  const [shopping, setShopping] = useState<ShoppingList | null>(null);
  const [busy, setBusy] = useState<'nutrition' | 'shopping' | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function loadNutrition() {
    setBusy('nutrition');
    setError(null);
    try {
      const res = await getNutrition(planId);
      setNutrition(res.reportData);
    } catch (err) {
      setError(err instanceof Error ? err.message : '알 수 없는 오류');
    } finally {
      setBusy(null);
    }
  }

  async function loadShopping() {
    setBusy('shopping');
    setError(null);
    try {
      const res = await getShoppingList(planId);
      setShopping(res.listData);
    } catch (err) {
      setError(err instanceof Error ? err.message : '알 수 없는 오류');
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="analysis">
      <div className="analysis-actions">
        <button
          type="button"
          className="btn btn-outline"
          onClick={loadNutrition}
          disabled={busy !== null}
        >
          {busy === 'nutrition' ? '분석 중…' : '📊 영양 분석 보기'}
        </button>
        <button
          type="button"
          className="btn btn-outline"
          onClick={loadShopping}
          disabled={busy !== null}
        >
          {busy === 'shopping' ? '작성 중…' : '🛒 장보기 리스트'}
        </button>
      </div>

      {error && <div className="error">{error}</div>}
      {nutrition && <NutritionView report={nutrition} />}
      {shopping && <ShoppingView list={shopping} />}
    </div>
  );
}

function NutritionView({ report }: { report: NutritionReport }) {
  const { macroRatio } = report;
  return (
    <div className="card report">
      <h3>영양 분석 보고서</h3>
      <p className="report-cal">
        일평균 <strong>{report.avgDailyCalories}</strong> kcal
      </p>

      <div className="macro">
        <MacroBar label="탄수화물" pct={macroRatio.carbsPct} />
        <MacroBar label="단백질" pct={macroRatio.proteinPct} />
        <MacroBar label="지방" pct={macroRatio.fatPct} />
      </div>

      <h4>주요 영양소 충족도</h4>
      <div className="micros">
        {report.micronutrients.map((m, i) => (
          <div className="micro" key={i}>
            <span>{m.name}</span>
            <span className="micro-pct">{m.adequacyPct}%</span>
          </div>
        ))}
      </div>

      <div className="report-cols">
        <div>
          <h4>강점</h4>
          <ul>
            {report.strengths.map((s, i) => (
              <li key={i}>{s}</li>
            ))}
          </ul>
        </div>
        <div>
          <h4>개선점</h4>
          <ul>
            {report.improvements.map((s, i) => (
              <li key={i}>{s}</li>
            ))}
          </ul>
        </div>
      </div>

      <h4>종합 조언</h4>
      <p className="advice">{report.advice}</p>
    </div>
  );
}

function MacroBar({ label, pct }: { label: string; pct: number }) {
  return (
    <div className="macro-row">
      <span className="macro-label">{label}</span>
      <div className="macro-track">
        <div className="macro-fill" style={{ width: `${pct}%` }} />
      </div>
      <span className="macro-pct">{pct}%</span>
    </div>
  );
}

function ShoppingView({ list }: { list: ShoppingList }) {
  return (
    <div className="card shopping">
      <h3>장보기 리스트</h3>
      <div className="shop-grid">
        {list.categories.map((cat) => (
          <div className="shop-cat" key={cat.category}>
            <h4>{CATEGORY_LABEL[cat.category] ?? cat.category}</h4>
            <ul>
              {cat.items.map((it, i) => (
                <li key={i}>
                  <span>{it.name}</span>
                  <span className="amount">
                    {it.totalAmount}
                    {it.unit}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </div>
  );
}

// ④ 요리 이미지 (Bedrock, 매번 재생성)
function DishImage({
  planId,
  recipeId,
}: {
  planId: string;
  recipeId: string;
}) {
  const [image, setImage] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function generate() {
    setLoading(true);
    setError(null);
    try {
      const res = await generateRecipeImage(planId, recipeId);
      setImage(res.image);
    } catch (err) {
      setError(err instanceof Error ? err.message : '알 수 없는 오류');
    } finally {
      setLoading(false);
    }
  }

  if (image) {
    return (
      <div className="dish-image">
        <img src={image} alt="완성 요리 이미지" />
        <button
          type="button"
          className="btn btn-outline btn-sm"
          onClick={generate}
          disabled={loading}
        >
          {loading ? '생성 중…' : '다시 생성'}
        </button>
      </div>
    );
  }

  return (
    <div className="dish-image">
      <button
        type="button"
        className="btn btn-outline btn-sm"
        onClick={generate}
        disabled={loading}
      >
        {loading ? '이미지 생성 중… (10~20초)' : '🖼️ 완성 요리 이미지 생성'}
      </button>
      {error && <p className="dish-error">{error}</p>}
    </div>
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
  planId,
  onClose,
}: {
  view: RecipeView;
  planId: string;
  onClose: () => void;
}) {
  const { day, mealTime, loading, error, detail, recipeId } = view;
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

            {recipeId && <DishImage planId={planId} recipeId={recipeId} />}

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
