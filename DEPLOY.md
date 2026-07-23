# 배포 가이드 (단계 3)

구성: **S3(프론트) → EC2/NestJS → Lambda(AI) + RDS(MySQL)**

배포 순서: **① RDS 스키마 → ② Lambda 배포 → ③ EC2 백엔드 실행 → ④ S3 프론트**
(백엔드가 Lambda를 invoke하고 RDS에 붙으므로 Lambda·RDS가 먼저 준비돼야 함)

리전 가정: Lambda·EC2 = 하나의 리전(예: `us-east-1`). 이미지 Lambda 내부의 Bedrock 호출도 `us-east-1`.

---

## 1. 환경변수 — 무엇을, 어디서 얻어서, 어디에 등록하나

### (A) 백엔드 `.env` — EC2의 `recipe_planner/packages/backend/.env` (또는 루트 `.env`)
| 변수 | 값 | 어디서 |
|---|---|---|
| `DB_HOST` | RDS 엔드포인트 | RDS 콘솔 → 데이터베이스 → 연결&보안 → 엔드포인트 |
| `DB_PORT` | `3306` | RDS 기본 |
| `DB_USER` | 마스터 사용자명 | RDS 생성 시 지정한 값 |
| `DB_PASSWORD` | 비밀번호 | RDS 생성 시 지정한 값 |
| `DB_NAME` | **기존 데이터베이스(스키마) 이름** | 네가 만든 DB 이름 |
| `AWS_REGION` | Lambda 배포 리전 (예 `us-east-1`) | 직접 지정 |
| `LAMBDA_TEXT_FN` | `recipe-planner-text-ai` | 아래 2에서 만든 함수명과 일치 |
| `LAMBDA_IMAGE_FN` | `recipe-planner-image-ai` | 위와 동일 |
| `HOST` | `0.0.0.0` | 외부 접속 허용 위해 필수 |
| `PORT` | `3000` | (원하면 `80`) |

> 백엔드에는 `GEMINI_API_KEY`·`BEDROCK_*` **불필요** — 그건 Lambda가 쓴다.
> AWS 자격증명도 `.env`에 넣지 말 것 → **EC2 인스턴스 IAM 역할**로 처리(아래 5).

### (B) 텍스트 Lambda 환경변수 (`recipe-planner-text-ai`)
| 변수 | 값 |
|---|---|
| `GEMINI_API_KEY` | 기존 발급 키 |

### (C) 이미지 Lambda 환경변수 (`recipe-planner-image-ai`)
| 변수 | 값 |
|---|---|
| `BEDROCK_REGION` | `us-east-1` |
| `BEDROCK_IMAGE_MODEL` | `amazon.nova-canvas-v1:0` |

> 이미지 Lambda는 자격증명 대신 **실행 역할**에 `bedrock:InvokeModel` 권한.

### (D) 프론트 빌드 변수 (아래 4)
`packages/frontend/.env.production` 에 `VITE_API_BASE_URL=http://<EC2주소>:3000`

---

## 2. Lambda 배포

```bash
# 로컬에서 번들 + zip 생성
cd packages/lambdas
npm run package        # → dist-bundle/text-ai.zip, dist-bundle/image-ai.zip
```

### 최초 생성 (`<ACCT>`, 역할 ARN, `<REGION>` 채우기)
```bash
# 텍스트 (Gemini)
aws lambda create-function --function-name recipe-planner-text-ai \
  --runtime nodejs20.x --handler index.handler \
  --role arn:aws:iam::<ACCT>:role/<lambda-exec-role> \
  --timeout 30 --memory-size 512 --region <REGION> \
  --zip-file fileb://dist-bundle/text-ai.zip \
  --environment "Variables={GEMINI_API_KEY=<키>}"

# 이미지 (Bedrock) — 역할에 bedrock:InvokeModel 필요
aws lambda create-function --function-name recipe-planner-image-ai \
  --runtime nodejs20.x --handler index.handler \
  --role arn:aws:iam::<ACCT>:role/<lambda-bedrock-role> \
  --timeout 60 --memory-size 512 --region <REGION> \
  --zip-file fileb://dist-bundle/image-ai.zip \
  --environment "Variables={BEDROCK_REGION=us-east-1,BEDROCK_IMAGE_MODEL=amazon.nova-canvas-v1:0}"
```

### 코드 갱신 (재배포)
```bash
npm run package
aws lambda update-function-code --function-name recipe-planner-text-ai \
  --zip-file fileb://dist-bundle/text-ai.zip --region <REGION>
aws lambda update-function-code --function-name recipe-planner-image-ai \
  --zip-file fileb://dist-bundle/image-ai.zip --region <REGION>
```

### 단독 테스트
```bash
aws lambda invoke --function-name recipe-planner-text-ai \
  --payload '{"action":"mealPlan","input":{"preferredIngredients":["두부"],"servings":2,"difficulty":"EASY"}}' \
  --cli-binary-format raw-in-base64-out out.json --region <REGION>
cat out.json
```

> **핸들러 경로 = `index.handler`**, 런타임 `nodejs20.x`.
> timeout: 텍스트 30s+, 이미지 60s (기본 3s면 타임아웃). memory 512MB 권장.
> 함수명이 백엔드 `.env`의 `LAMBDA_TEXT_FN`/`LAMBDA_IMAGE_FN`, 리전이 `AWS_REGION`과 **반드시 일치**.

---

## 3. RDS — 기존 DB에 테이블만 추가

**중요: 연결한다고 테이블이 자동 생성되지 않는다.** 이 프로젝트는 `synchronize: false`
(TypeORM이 스키마를 건드리지 않음)라 **수동으로 `schema.sql`을 1회 실행**해야 한다.

- 새 데이터베이스는 만들 필요 없음. **기존 DB에 테이블 4개만 추가**하면 되고, 문제 없다
  (테이블명 `meal_plan/recipe/nutrition_report/shopping_list`가 안 겹치기만 하면 됨).
- 백엔드 `.env`의 `DB_NAME`을 그 **기존 DB 이름**으로 지정.

```bash
# FK 생성 권한이 있으면 (기본 스키마)
mysql -h <RDS엔드포인트> -u <user> -p <기존DB명> < schema.sql

# FK 권한이 없으면 (RDS 제한 계정 — 이 경우가 흔함)
mysql -h <RDS엔드포인트> -u <user> -p <기존DB명> < schema.rds.sql
```
(EC2에서 실행하는 게 편함. `sudo dnf install -y mariadb105` 로 mysql 클라이언트 설치)

```sql
-- 확인
USE <기존DB명>;
SHOW TABLES;   -- meal_plan, nutrition_report, recipe, shopping_list 4개
```

> RDS 보안그룹: EC2 보안그룹으로부터 3306 인바운드 허용.

---

## 4. EC2 — 서버 실행

```bash
# (Amazon Linux 2023 기준) 도구 설치
sudo dnf install -y git
curl -fsSL https://rpm.nodesource.com/setup_20.x | sudo bash -
sudo dnf install -y nodejs

# 클론 & 빌드
git clone https://github.com/minjaehan/recipe_planner.git
cd recipe_planner
npm install
npm run build -w @recipe-planner/backend    # → packages/backend/dist

# .env 작성 (위 1-A)
nano packages/backend/.env

# 실행 (임시)
node packages/backend/dist/main.js
# → "[backend] listening on http://0.0.0.0:3000" 뜨면 성공
```

### 상주 실행 (pm2)
```bash
sudo npm i -g pm2
pm2 start packages/backend/dist/main.js --name recipe-backend
pm2 save
pm2 startup   # 출력되는 명령 복사 실행 → 부팅 시 자동시작
```

> EC2 보안그룹: 인바운드에 `PORT`(3000) 열기. (80으로 서비스하려면 `.env` PORT=80 + 권한, 또는 nginx 리버스 프록시)
> 확인: 브라우저/`curl http://<EC2주소>:3000/api/health` → `{"status":"ok"}`

---

## 5. Lambda 연결 (IAM)

호출 사슬: **EC2 → (invoke) → Lambda → (image만) Bedrock**

- **EC2 인스턴스 역할** (EC2 → Lambda): 정책에 아래 추가
  ```json
  { "Effect": "Allow", "Action": "lambda:InvokeFunction",
    "Resource": [
      "arn:aws:lambda:<REGION>:<ACCT>:function:recipe-planner-text-ai",
      "arn:aws:lambda:<REGION>:<ACCT>:function:recipe-planner-image-ai"
    ] }
  ```
  → EC2 콘솔 → 인스턴스 → 보안 → IAM 역할 연결. `.env`엔 AWS 키 넣지 않는다(역할이 자동 주입).

- **이미지 Lambda 실행 역할** (Lambda → Bedrock):
  ```json
  { "Effect": "Allow", "Action": "bedrock:InvokeModel",
    "Resource": "arn:aws:bedrock:us-east-1::foundation-model/amazon.nova-canvas-v1:0" }
  ```
  + 기본 `AWSLambdaBasicExecutionRole`(로그). us-east-1 Bedrock 콘솔에서 모델 **액세스 승인** 필요.

- **텍스트 Lambda 실행 역할**: 외부 호출이 Gemini(HTTPS)라 특별 권한 불필요, 기본 실행 역할만.

### 연결 검증 (전 구간)
```bash
curl http://<EC2주소>:3000/api/health                         # 200
curl -X POST http://<EC2주소>:3000/api/meal-plans \
  -H "Content-Type: application/json" \
  -d '{"preferredIngredients":["두부"],"servings":2,"difficulty":"EASY"}'
# → 7일 식단 JSON 이면 EC2→Lambda→Gemini→RDS 저장까지 성공
```

---

## 6. 프론트(S3) 빌드 & 업로드

```bash
cd packages/frontend
# 백엔드 주소 주입 (.env.production 권장)
echo "VITE_API_BASE_URL=http://<EC2주소>:3000" > .env.production
npm run build            # → packages/frontend/dist

# S3 업로드 (정적 웹호스팅 활성화된 버킷)
aws s3 sync dist/ s3://<버킷명>/ --delete
```

- S3 버킷: 속성 → 정적 웹 호스팅 ON, 인덱스 문서 `index.html`.
- CORS: 백엔드는 이미 `enableCors()`(전체 허용)라 S3 오리진에서 호출 OK.
- 이 앱은 SPA 라우터가 없어 리다이렉트 규칙 불필요.
- ⚠️ **mixed content**: S3를 CloudFront `https`로 서빙하면 백엔드도 `https`여야 함
  (https 페이지가 http API 호출 시 브라우저가 차단). 우선은 S3 http 웹호스팅 + EC2 http 조합이면 문제 없음.

---

## 트러블슈팅
- `AI 처리에 실패 (Lambda 호출 실패)` → EC2 역할의 `lambda:InvokeFunction`, 함수명/리전 일치 확인.
- `AI 이미지 생성 실패` → 이미지 Lambda 역할 `bedrock:InvokeModel` + us-east-1 모델 액세스 승인.
- DB 연결 실패 → RDS 보안그룹 3306(EC2 SG 허용), `DB_*` 값, `DB_NAME`이 기존 DB인지.
- 프론트에서 요청이 `localhost`로 감 → `VITE_API_BASE_URL` 없이 빌드됨. 다시 빌드.
