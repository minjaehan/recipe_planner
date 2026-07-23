# 배포 가이드 (단계 3)

구성: **S3(프론트) → EC2/NestJS → Lambda(텍스트 AI) + RDS(MySQL)**

배포 순서: **① RDS 스키마 → ② 텍스트 Lambda → ③ EC2 백엔드 → ④ S3 프론트**

리전: 계정이 **us-east-1**로 제한됨(`RestrictRegionVirginia`). Lambda·EC2 모두 us-east-1.

> ④ 요리 이미지(Bedrock) 기능은 계정 제약(us-east-1에 활성 텍스트→이미지 모델 없음,
> Gemini 무료티어 이미지 불가)으로 **제거**됨. 나머지 6개 기능은 정상.

---

## 1. 환경변수

### (A) 백엔드 `.env` — EC2의 `recipe_planner/packages/backend/.env` (또는 루트 `.env`)
| 변수 | 값 | 어디서 |
|---|---|---|
| `DB_HOST` | RDS 엔드포인트 | RDS 콘솔 → 연결&보안 |
| `DB_PORT` | `3306` | RDS 기본 |
| `DB_USER` / `DB_PASSWORD` | RDS 계정 | 생성 시 지정값 |
| `DB_NAME` | **기존 DB(스키마) 이름** | 네가 만든 DB |
| `AWS_REGION` | `us-east-1` | Lambda 배포 리전 |
| `LAMBDA_TEXT_FN` | `recipe-planner-text-ai` | 배포한 함수명과 일치 |
| `HOST` | `0.0.0.0` | 외부 접속 허용 |
| `PORT` | `3000` | (원하면 80) |

> 백엔드엔 `GEMINI_API_KEY`·AWS 키 **불필요**. Gemini는 Lambda가 쓰고, AWS 인증은 **EC2 IAM 역할**.

### (B) 텍스트 Lambda 환경변수 (`recipe-planner-text-ai`)
| 변수 | 값 |
|---|---|
| `GEMINI_API_KEY` | 발급 키 |

### (C) 프론트 빌드 변수
`packages/frontend/.env.production` → `VITE_API_BASE_URL=http://<EC2주소>:3000`

---

## 2. 텍스트 Lambda 배포

```bash
cd packages/lambdas
npm run package        # → dist-bundle/text-ai.zip
```
- **콘솔**: 함수 생성 → Node.js 20.x → `text-ai.zip` 업로드 → 핸들러 `index.handler`
  → 제한시간 30초, 메모리 512MB → 환경변수 `GEMINI_API_KEY` → 테스트
- **테스트 이벤트**:
  ```json
  {"action":"mealPlan","input":{"preferredIngredients":["두부"],"servings":2,"difficulty":"EASY"}}
  ```
  → 7일 식단 JSON 이면 성공.
- **코드 갱신 시**(CLI 가능하면): `aws lambda update-function-code --function-name recipe-planner-text-ai --zip-file fileb://dist-bundle/text-ai.zip --region us-east-1`

> 함수명이 백엔드 `.env`의 `LAMBDA_TEXT_FN`, 리전이 `AWS_REGION`과 **일치**해야 함.

---

## 3. RDS — 기존 DB에 테이블 추가

**연결한다고 테이블이 자동 생성되지 않는다** (`synchronize:false`). **수동 1회 실행** 필요.
- 새 DB 만들 필요 없음. 기존 DB에 테이블 4개만 추가 (`DB_NAME`을 그 DB로).

```bash
mysql -h <RDS엔드포인트> -u <user> -p <기존DB명> < schema.sql       # FK 권한 있으면
mysql -h <RDS엔드포인트> -u <user> -p <기존DB명> < schema.rds.sql   # FK 권한 없으면
# 확인
mysql -h <RDS> -u <user> -p -e "USE <DB>; SHOW TABLES;"   # 4개
```
> RDS 보안그룹: EC2 SG로부터 3306 인바운드 허용.

---

## 4. EC2 — 서버 실행

```bash
sudo dnf install -y git
curl -fsSL https://rpm.nodesource.com/setup_20.x | sudo bash -
sudo dnf install -y nodejs

git clone https://github.com/minjaehan/recipe_planner.git
cd recipe_planner
npm install
npm run build -w @recipe-planner/backend
nano packages/backend/.env          # 위 1-A

# 상주 실행
sudo npm i -g pm2
pm2 start packages/backend/dist/main.js --name recipe-backend
pm2 save && pm2 startup             # 출력 명령 실행 → 부팅 자동시작
```
> EC2 보안그룹 인바운드 `PORT`(3000) 열기.
> 확인: `curl http://<EC2주소>:3000/api/health` → `{"status":"ok"}`

---

## 5. IAM (Lambda 연결)

- **EC2 인스턴스 역할** → `lambda:InvokeFunction` (텍스트 함수 리소스):
  ```json
  { "Effect":"Allow","Action":"lambda:InvokeFunction",
    "Resource":"arn:aws:lambda:us-east-1:<ACCT>:function:recipe-planner-text-ai" }
  ```
  `.env`엔 AWS 키 넣지 않음(역할이 자동 주입).
- **텍스트 Lambda 실행 역할**: 기본 실행 역할(로그)만. Gemini는 외부 HTTPS라 추가 권한 불필요.

### 연결 검증
```bash
curl http://<EC2주소>:3000/api/health
curl -X POST http://<EC2주소>:3000/api/meal-plans \
  -H "Content-Type: application/json" \
  -d '{"preferredIngredients":["두부"],"servings":2,"difficulty":"EASY"}'
# → 7일 식단 JSON 이면 EC2→Lambda→Gemini→RDS 저장까지 성공
```

---

## 6. 프론트(S3)

```bash
cd packages/frontend
echo "VITE_API_BASE_URL=http://<EC2주소>:3000" > .env.production
npm run build
aws s3 sync dist/ s3://<버킷명>/ --delete
```
- S3 정적 웹호스팅 ON, 인덱스 `index.html`.
- 백엔드 `enableCors()`로 S3 오리진 허용됨.
- ⚠️ S3를 CloudFront `https`로 서빙하면 백엔드도 `https`여야 함(mixed content). S3 http + EC2 http면 무방.

---

## 트러블슈팅
- `AI 처리 실패 (Lambda 호출 실패)` → EC2 역할의 `lambda:InvokeFunction`, 함수명/리전 일치 확인.
- DB 연결 실패 → RDS SG 3306, `DB_*` 값, `DB_NAME`이 기존 DB인지.
- 프론트 요청이 `localhost`로 감 → `VITE_API_BASE_URL` 없이 빌드됨. 다시 빌드.
