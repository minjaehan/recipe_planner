# 레시피 플래너 (Recipe Planner)

이 문서는 프로젝트의 설계와 모든 결정사항을 담은 컨텍스트 파일입니다.
개발을 시작하거나 이어갈 때 이 문서의 맥락을 따릅니다.

---

## 1. 프로젝트 개요

AI가 사용자 입력을 바탕으로 주간 식단표·레시피·영양분석·장보기 리스트를 생성해주는
웹 서비스. 학습 목적의 토이 프로젝트이며, **MSA/서버리스 아키텍처 경험**이 주요 학습 목표.

### 기능 흐름 (7단계)

1. **입력**: 선호 식재료(필수), 제외 식재료(선택), 인원 수(1~8명 슬라이더),
   요리 난이도(필수), 선호 음식 종류(선택)
2. **주간 식단표 생성**: 월~일 7일 × 아침·점심·저녁 = 21개 메뉴 자동 생성.
   각 메뉴에 예상 칼로리 + 조리 시간 표시
3. **상세 레시피**: 요일 + 식사 시간을 지정하면 해당 메뉴의 상세 레시피 생성
   (인원수 반영 재료 목록, 단계별 조리법, 조리 팁, 예상 조리 시간).
   **요일·식사 시간 중 하나라도 없으면 생성 안 함**
4. **요리 이미지**: 상세 레시피 기반으로 완성 요리 이미지 자동 생성 (전문 음식 사진 스타일)
5. **영양 분석 보고서**: 주간 식단 전체 대상. 일평균 칼로리, 탄단지 비율,
   비타민·미네랄 충족도, 강점·개선점, 건강 조언
6. **장보기 리스트**: 일주일치 재료를 육류/채소/유제품/곡물/양념/기타로 분류.
   수량·예상 용량 포함, 제외 식재료 자동 제외
7. **챗봇**: 하단 채팅창에서 식단·레시피에 대해 자유 질문.
   현재 생성된 주간 식단표 + 상세 레시피를 컨텍스트로 인식

---

## 2. 아키텍처

```
[React / TypeScript]  ← S3 정적 호스팅
        ↓ HTTP
[EC2 / NestJS(TypeScript)]  ← 입력 검증, DB CRUD, Lambda 오케스트레이션
    ├─ RDS(MySQL) 직접 접근 (커넥션 풀 관리)
    └─ 각 기능별 Lambda 동기 호출 (AWS SDK, RequestResponse)
            ↓
[Lambda / Node.js(TypeScript)]  ← AI 호출 전담
    ├─ 텍스트(식단·레시피·영양분석·장보기·챗봇) → Gemini (Google AI Studio)
    └─ 이미지(요리 사진) → Bedrock
```

- **프론트 → 백엔드 통신만 존재**. React는 EC2하고만 통신하고 Lambda는 EC2 뒤에 숨음.
- **EC2가 지휘자, Lambda는 연주자** 구조 (완전 서버리스 아님).
  RDS 접근을 위한 VPC/커넥션 복잡성을 EC2가 흡수 → Lambda는 순수 AI 호출 함수로 단순화.

### 기술 스택

- 프론트엔드: React + TypeScript + Vite (S3 호스팅)
- 백엔드: NestJS + TypeScript (EC2), TypeORM
- Lambda: Node.js + TypeScript
- DB: RDS **MySQL 8.0**
- AI: 텍스트 = Gemini (AI Studio, API 키 발급 완료) / 이미지 = AWS Bedrock

---

## 3. 확정된 주요 결정사항

- **HTTP만 사용** (HTTPS 미적용). 단, API Gateway 경유 구간은 자연히 HTTPS가 됨.
- **사용자 인증·구분 없음**. "가장 최근 생성된 식단"을 `created_at DESC LIMIT 1`로 조회.
  사용자 식별 컬럼(user_id/session_id) 없음.
- **텍스트 데이터(식단표·레시피·영양분석·장보기)는 DB 저장 → 재사용(캐싱)**.
  같은 요일·끼니 레시피 재요청 시 UNIQUE 키로 캐시 조회.
- **이미지는 저장 안 함 → 매번 재생성**. S3/DB 저장 로직 없음, base64로 바로 반환.
- **장보기 리스트 재료 합산은 AI에 위임** (백엔드에서 정규화·합산하지 않음).
- **AI 모델 분리 근거**:
  - 텍스트 = Gemini: 이미 키 발급됨 + `responseSchema`로 JSON 구조화 출력 강제 가능(파싱 안정성).
  - 이미지 = Bedrock: 학습상 두 플랫폼 경험 + AWS IAM 통합 + JSON 정합성 불필요.
  - ※ Bedrock 이미지 모델은 리전별 액세스 여부 상이 → 배포 리전에서 사전 확인 필요.
- **DB**: RDS MySQL. 계정 권한 제한으로 **새 schema(database) 생성 불가, 기존 schema 안에 테이블 생성만 가능**.
  → 기존 schema 이름을 TypeORM `database` 옵션에 지정. 혼자 쓰는 schema라 테이블명 접두어 불필요.
- **`synchronize: false` 고정** (로컬·RDS 양쪽). 테이블은 아래 `CREATE TABLE` SQL로 수동 생성.
  TypeORM은 연결만 담당. (엔티티 변경 시 실제 테이블을 멋대로 바꿔 데이터 유실하는 것 방지.)
  ※ RDS 계정에 FK 생성 권한이 없으면 CREATE TABLE의 CONSTRAINT(FK) 줄을 제거하고
    관계는 애플리케이션 레벨에서 관리.

---

## 4. DB 스키마

`meal_plan`이 중심(hub). 나머지 3개 테이블이 여기 매달림.

- `meal_plan` 1 : N `recipe`
- `meal_plan` 1 : 1 `nutrition_report`
- `meal_plan` 1 : 1 `shopping_list`

입력값(선호 식재료 등)은 `meal_plan`에 함께 저장 (별도 입력 테이블 없음 — 가장 단순).

### CREATE TABLE SQL (MySQL 8.0)

로컬 MySQL과 RDS 양쪽에 실행.

```sql
CREATE TABLE meal_plan (
  id                    BIGINT       NOT NULL AUTO_INCREMENT,
  created_at            TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  preferred_ingredients JSON         NOT NULL,          -- string[]
  excluded_ingredients  JSON         NULL,              -- string[] | null
  servings              TINYINT      NOT NULL,          -- 1~8
  difficulty            VARCHAR(10)  NOT NULL,           -- EASY | MEDIUM | HARD
  preferred_cuisine     JSON         NULL,              -- string[] | null
  plan_data             JSON         NULL,              -- WeeklyPlan (생성 후 채움)
  PRIMARY KEY (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE recipe (
  id            BIGINT       NOT NULL AUTO_INCREMENT,
  meal_plan_id  BIGINT       NOT NULL,
  day_of_week   VARCHAR(3)   NOT NULL,   -- MON..SUN
  meal_time     VARCHAR(10)  NOT NULL,   -- BREAKFAST | LUNCH | DINNER
  recipe_data   JSON         NOT NULL,   -- RecipeDetail
  created_at    TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_recipe_slot (meal_plan_id, day_of_week, meal_time),  -- 캐싱 키
  CONSTRAINT fk_recipe_meal_plan FOREIGN KEY (meal_plan_id)
    REFERENCES meal_plan (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE nutrition_report (
  id            BIGINT     NOT NULL AUTO_INCREMENT,
  meal_plan_id  BIGINT     NOT NULL,
  report_data   JSON       NOT NULL,     -- NutritionReport
  created_at    TIMESTAMP  NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_nutrition_plan (meal_plan_id),   -- 1:1
  CONSTRAINT fk_nutrition_meal_plan FOREIGN KEY (meal_plan_id)
    REFERENCES meal_plan (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE shopping_list (
  id            BIGINT     NOT NULL AUTO_INCREMENT,
  meal_plan_id  BIGINT     NOT NULL,
  list_data     JSON       NOT NULL,     -- ShoppingList
  created_at    TIMESTAMP  NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_shopping_plan (meal_plan_id),    -- 1:1
  CONSTRAINT fk_shopping_meal_plan FOREIGN KEY (meal_plan_id)
    REFERENCES meal_plan (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
```

---

## 5. JSON 계약 (전 계층 공유 타입)

`packages/shared/src/types.ts`에 위치. 프론트·백엔드·Lambda가 공유.
Gemini `responseSchema`도 여기서 파생. 각 JSON 컬럼의 실제 내용물.

```typescript
// ===== 공통 =====
export type DayOfWeek = 'MON' | 'TUE' | 'WED' | 'THU' | 'FRI' | 'SAT' | 'SUN';
export type MealTime  = 'BREAKFAST' | 'LUNCH' | 'DINNER';
export type Difficulty = 'EASY' | 'MEDIUM' | 'HARD';

// ===== 입력값 =====
export interface PlannerInput {
  preferredIngredients: string[];   // 선호 식재료 (필수)
  excludedIngredients?: string[];   // 제외 식재료 (선택)
  servings: number;                 // 1~8
  difficulty: Difficulty;           // 난이도 (필수)
  preferredCuisine?: string[];      // 선호 음식 종류 (선택)
}

// ===== ② 주간 식단표 → meal_plan.plan_data =====
export interface MealSlot {
  name: string;
  calories: number;    // kcal
  cookTimeMin: number; // 분
}
export interface DayPlan {
  day: DayOfWeek;
  breakfast: MealSlot;
  lunch: MealSlot;
  dinner: MealSlot;
}
export type WeeklyPlan = DayPlan[]; // 정확히 7개

// ===== ③ 상세 레시피 → recipe.recipe_data =====
export interface Ingredient {
  name: string;
  amount: number;   // servings가 이미 반영된 수량
  unit: string;     // g, ml, 개, 큰술 등
}
export interface RecipeStep {
  order: number;
  instruction: string;
}
export interface RecipeDetail {
  menuName: string;
  servings: number;
  ingredients: Ingredient[];
  steps: RecipeStep[];
  tips: string[];
  cookTimeMin: number;
}

// ===== ⑤ 영양 분석 → nutrition_report.report_data =====
export interface Micronutrient {
  name: string;         // 예: "비타민 C"
  adequacyPct: number;  // 권장량 대비 충족도(%)
}
export interface NutritionReport {
  avgDailyCalories: number;
  macroRatio: { carbsPct: number; proteinPct: number; fatPct: number };
  micronutrients: Micronutrient[];
  strengths: string[];
  improvements: string[];
  advice: string;
}

// ===== ⑥ 장보기 리스트 → shopping_list.list_data =====
export type ShoppingCategory =
  | 'MEAT' | 'VEGETABLE' | 'DAIRY' | 'GRAIN' | 'SEASONING' | 'ETC';
export interface ShoppingItem {
  name: string;
  totalAmount: number; // 여러 레시피 합산 수량 (AI가 합산)
  unit: string;
}
export interface ShoppingList {
  categories: { category: ShoppingCategory; items: ShoppingItem[] }[];
}
```

---

## 6. REST 엔드포인트 (EC2 / NestJS)

| 흐름 | 메서드 · 경로 | 동작 |
|---|---|---|
| ①② 입력+식단 생성 | `POST /meal-plans` | `PlannerInput` 받음 → meal_plan 생성 → 식단 Lambda → plan_data 저장 → 반환 |
| 최신 식단 조회 | `GET /meal-plans/latest` | created_at DESC LIMIT 1 |
| ③ 상세 레시피 | `POST /meal-plans/:id/recipes` | `{day, mealTime}`(둘 다 필수) → 캐시 조회, 없으면 Lambda 생성 후 저장 |
| ④ 요리 이미지 | `POST /meal-plans/:id/recipes/:recipeId/image` | 레시피 읽어 이미지 Lambda(Bedrock) → base64 반환 (저장 안 함) |
| ⑤ 영양 분석 | `POST /meal-plans/:id/nutrition` | 있으면 반환, 없으면 Lambda 생성 후 저장 (1:1) |
| ⑥ 장보기 리스트 | `POST /meal-plans/:id/shopping-list` | plan_data + servings + 제외재료 → Lambda가 합산·분류 |
| ⑦ 챗봇 | `POST /meal-plans/:id/chat` | `{message, history}` → 식단+레시피 컨텍스트 붙여 Lambda |

- ③의 "요일·식사 시간 중 하나라도 없으면 생성 안 함" → NestJS DTO 필수값 검증으로 처리.
- ⑦ 대화 기록은 프론트가 보관 후 매번 `history`로 전송 → 채팅 테이블 불필요.

---

## 7. 프로젝트 구조 (모노레포 / npm workspaces)

전 계층 TS이고 JSON 계약 타입을 공유하므로 한 저장소에 두고 shared 패키지로 타입 공유.
(Nx·Turborepo는 과함, npm workspaces로 충분)

```
recipe-planner/
├─ package.json              # npm workspaces 루트
├─ docker-compose.yml        # 로컬 MySQL
├─ .env.example              # 접속정보 템플릿 (실제 .env는 gitignore)
├─ schema.sql                # 위 CREATE TABLE SQL
└─ packages/
   ├─ shared/                # JSON 계약 타입만 (섹션 5의 types.ts)
   │  └─ src/types.ts
   ├─ frontend/              # React + Vite + TS
   ├─ backend/               # NestJS
   └─ lambdas/               # 단계 2에서 채움 (지금은 비워둠)
```

`shared`는 타입 정의만 → 컴파일 시 erased되므로 별도 빌드 없이 import 가능.

### docker-compose.yml (로컬 MySQL)

```yaml
services:
  mysql:
    image: mysql:8.0
    ports:
      - "3306:3306"
    environment:
      MYSQL_ROOT_PASSWORD: localdev
      MYSQL_DATABASE: recipe_planner
    volumes:
      - mysql_data:/var/lib/mysql
volumes:
  mysql_data:
```

### .env.example

```bash
DB_HOST=localhost          # 배포 시 → RDS 엔드포인트
DB_PORT=3306
DB_USER=root               # 배포 시 → RDS 계정
DB_PASSWORD=localdev
DB_NAME=recipe_planner     # 배포 시 → 기존 schema 이름
GEMINI_API_KEY=...         # 이미 발급받아 둔 키
AWS_REGION=ap-northeast-2  # Bedrock/Lambda용 (단계 2~3)
```

### TypeORM 연결 (backend)

```typescript
TypeOrmModule.forRoot({
  type: 'mysql',
  host: process.env.DB_HOST,
  port: Number(process.env.DB_PORT),
  username: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME,
  entities: [MealPlan, Recipe, NutritionReport, ShoppingList],
  synchronize: false,   // ★ 항상 false
})
```

---

## 8. 개발 프로세스 (중요)

**개발은 100% 로컬에서(실시간 피드백), 클라우드는 완성본을 올리는 최종 목적지.**
클라우드(EC2/Lambda)에 SSH로 붙어 직접 코드 수정하는 방식은 금지.

### 단계 0 — 로컬 환경 세팅
1. 모노레포 폴더 구조 + npm workspaces
2. `docker compose up -d` → 로컬 MySQL
3. `schema.sql` 실행 → 테이블 4개 생성 (synchronize:false이므로 수동 생성 필수)
4. NestJS `npm run start:dev` → MySQL 연결 성공 확인
5. React `npm run dev` → 백엔드 `GET /health` 200 확인

### 단계 1 — Lambda 없이 로컬에서 전체 기능 완성 (시간 대부분 투자)
- **처음부터 Lambda 만들지 말 것.** AI 호출 로직을 NestJS `AiService`에 임시로 넣음.
- 7개 기능 전부 브라우저에서 동작 확인.
- 여기서 AI 프롬프트 튜닝 / JSON 파싱 안정화 / DB 저장·캐싱 로직 등 어려운 부분을 다 잡음.
- 클라우드는 하나도 안 건드림.

### 단계 2 — AI 호출만 Lambda로 분리
- `AiService`의 AI 호출 코드를 Lambda로 이동.
- **인터페이스 유지, 구현만 교체**: `AiService.generateMealPlan(input)` 시그니처는 그대로,
  내부만 "직접 Gemini 호출" → "AWS SDK로 Lambda invoke"로 변경.
  → NestJS 나머지 코드(컨트롤러·DB)는 안 바뀜, 단계 1 결과물이 안 무너짐.
- Lambda 핸들러는 얇게, 실제 AI 로직은 평범한 함수로 → 로컬에서 node로 단독 실행/테스트 가능.

### 단계 3 — 클라우드 배포 (처음엔 수동)
- 프론트: `npm run build` → `aws s3 sync ./dist s3://<버킷>`
- NestJS: EC2에 코드 배포 후 실행, `.env`를 로컬 MySQL → RDS로 교체.
  EC2 보안그룹 80번 포트, RDS 보안그룹에서 EC2로부터 3306 허용.
- Lambda: zip 업로드 또는 SAM/Serverless.
- 익숙해지면 GitHub Actions로 자동화 (수동 → 자동 순서).

**이 흐름의 핵심**: 각 단계가 이전 단계를 안 무너뜨림. 클라우드에서 막혀도 로컬 완성본은
멀쩡하고, Lambda 분리가 꼬여도 단계 1의 NestJS 직접 호출 버전으로 되돌릴 수 있음.

---

## 9. 진행 상황 & 실제 구현 노트 (LIVE — 세션 간 컨텍스트 유지용)

> 이 섹션은 실제 구현하며 원래 설계에서 달라진 점과 배포 진행 상황을 기록한다.
> 위 1~8 섹션은 원 설계, 아래가 "실제 현재 상태".

### 완료 단계
- **단계 0 (로컬 환경)** ✅ — 모노레포(npm workspaces: shared/backend/frontend/lambdas),
  Docker MySQL, schema.sql, NestJS+TypeORM 연결, React+Vite, `GET /api/health` 200.
- **단계 1 (기능 구현)** ✅ — 7개 기능 로컬 완성 후 커밋.
- **단계 2 (Lambda 분리)** ✅ — AI 호출을 `packages/lambdas`로 이동, `AiService` 내부만
  `LambdaInvoker.invoke`(AWS SDK)로 교체. 시그니처/컨트롤러/DB 무변경.
- **단계 3 (배포)** ✅ **완료** — RDS 스키마 ✅, 텍스트 Lambda(Bedrock) ✅, 이미지 Lambda(Gemini) ✅,
  EC2 백엔드 도커 상주 ✅, S3 프론트 ✅. **7개 기능 전부 프로덕션 동작 확인.**
  (선택 잔여: GitHub Actions 자동화)

### 원 설계에서 바뀐 점 (중요)
1. **AI 모델 역할이 반전됨 (2026-07): 텍스트=Bedrock, 이미지=Gemini.**
   - 계기: Gemini 무료 티어 텍스트 20회/일(429) 반복 → 텍스트를 Bedrock으로 이전.
     Nova는 한국어가 횡설수설 → **Claude Haiku 4.5** 선택(한국어 품질).
   - 이미지는 새 Gemini 키(결제 활성화)로 부활 → 4번 기능 복구. **현재 기능 ①②③④⑤⑥⑦ 7개.**
2. **Lambda 2개**: `text-ai`(Bedrock, action 5종 분기) + `image-ai`(Gemini/Imagen).
   둘 다 핸들러 `index.handler`, Node.js 20.x. 백엔드는 `LAMBDA_TEXT_FN`/`LAMBDA_IMAGE_FN`로 각각 invoke.
   - ⚠️ **실제 배포 함수명은 `michael-han-recipe-text-ai` / `michael-han-recipe-image-ai`**.
     EC2 역할 `SafeRole-michael.han`이 **`michael-han-*` 접두어 함수만** 호출 허용(가드레일, 편집 불가).
     → 새 함수는 반드시 이 접두어로 생성해야 `AccessDeniedException` 없이 invoke됨.
     (코드/`.env.example`의 `recipe-planner-*`는 일반 예시 기본값일 뿐, 실제는 `.env`가 덮어씀.)
3. **텍스트 = Bedrock Converse + tool-use**로 JSON 구조화(Gemini responseSchema 대체).
   - 모델 기본 `us.anthropic.claude-haiku-4-5-20251001-v1:0`, env `BEDROCK_MODEL_ID`로 교체.
   - ⚠️ `claude-3-5-haiku-20241022`는 EOL(ResourceNotFound). 현재 살아있는 ID를 콘솔서 확인.
   - 인증=IAM(실행 역할 `bedrock:InvokeModel` + 콘솔 모델 액세스). **키 없음.**
   - **이미지 = Gemini `generateImages`(Imagen)**, 기본 `imagen-4.0-generate-001`(env `GEMINI_IMAGE_MODEL`).
     `@google/genai` 2.13.0, base64 data URL 반환·저장 안 함. 이미지 Lambda에 `GEMINI_API_KEY` 필요.
4. **REST 경로에 `/api` 전역 프리픽스**. 프론트는 `VITE_API_BASE_URL`로 백엔드 절대주소를
   주입받아 `${BASE}/api/...` 호출(dev는 빈값→Vite 프록시). 즉 배포 시 S3→EC2 직접 호출.
5. **AWS_REGION = us-east-1** (EC2·Lambda 동일). EC2 백엔드는 **도커 컨테이너 상주**(`--restart unless-stopped`).

### 로컬 개발 환경 특이사항
- **로컬 Docker MySQL은 호스트 포트 3307** (호스트에 MySQL80이 3306 점유). `.env` DB_PORT=3307.
  배포(RDS)는 3306.
- **NestJS 로컬은 `127.0.0.1` 바인딩 + listen 재시도**: 이 Windows+Node 환경은 `0.0.0.0`/`::`
  바인딩 시 간헐적 `listen EFAULT`(errno -4074) 크래시. main.ts에 EFAULT 재시도 로직 있음.
  배포(EC2)는 `HOST=0.0.0.0`.
- **watch(start:dev) 도는 중 `nest build`(deleteOutDir) 금지** — dist 충돌로 크래시. 검증은
  `tsc --noEmit` 사용.
- Lambda 로컬 단독 테스트: `npm run test:local -w @recipe-planner/lambdas -- <action>`.
  - 텍스트(mealPlan 등)는 **AWS 자격증명 필요**(로컬엔 AWS CLI 없음 → 콘솔 테스트 이벤트로 검증).
  - **이미지(`-- image`)는 `GEMINI_API_KEY`만 있으면 로컬에서 바로 검증**(AWS 불필요).

### 배포 인프라 / 원격
- Git 원격: `github.com/minjaehan/recipe_planner` (main). **push는 PowerShell로**(Git Bash는 Winsock 에러).
- 상세 배포 절차: **`DEPLOY.md`** 참조. RDS FK 권한 없을 때용 **`schema.rds.sql`** 별도 존재.
- Lambda 번들: `npm run package -w @recipe-planner/lambdas` → `dist-bundle/{text-ai,image-ai}.zip`
  (text=@aws-sdk external로 ~6KB, image=@google/genai 포함 ~275KB).
- EC2 백엔드는 도커: `docker run -d --restart unless-stopped -p 3000:3000 --env-file "$PWD/.env" recipe-planner`.
  레포가 중첩(`recipe_planner/recipe_planner`)이라 `--env-file`은 `$PWD/.env`. `.env`에 인라인 주석·공백 금지.

### 현재 REST 엔드포인트 (모두 `/api` 프리픽스)
`GET /api/health`, `POST /api/meal-plans`, `GET /api/meal-plans/latest`,
`POST /api/meal-plans/:id/recipes`, `POST /api/meal-plans/:id/recipes/:recipeId/image`,
`POST /api/meal-plans/:id/nutrition`, `POST /api/meal-plans/:id/shopping-list`,
`POST /api/meal-plans/:id/chat`.

### 다음 작업
핵심 배포는 전부 완료(7개 기능 프로덕션 동작). 남은 것은 선택 개선:
- GitHub Actions로 배포 자동화(Lambda 코드 갱신, 백엔드 도커 재배포, 프론트 S3 sync).
- 중첩 폴더(`recipe_planner/recipe_planner`) 정리.
- (원하면) 텍스트 Bedrock 모델 상향(Haiku→Sonnet)·이미지 모델 튜닝.
