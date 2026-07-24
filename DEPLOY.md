# 배포 가이드 (단계 3)

구성: **S3(프론트) → EC2/NestJS(도커) → Lambda(텍스트=Bedrock, 이미지=Gemini) + RDS(MySQL)**

배포 순서: **① RDS 스키마 → ② Lambda 2개 → ③ EC2 백엔드(도커) → ④ S3 프론트**

리전: 계정이 **us-east-1**로 제한됨(`RestrictRegionVirginia`). Lambda·EC2 모두 us-east-1.

> **AI 모델 배치(2026-07)**: 텍스트(식단·레시피·영양·장보기·챗봇)=Bedrock Claude Haiku,
> 이미지(요리 사진)=Gemini/Imagen. **7개 기능 전부 동작.** (초기엔 이미지 제거됐다가 부활)
>
> ⚠️ **함수명은 `michael-han-` 접두어 필수**: EC2 역할 `SafeRole-michael.han`이 가드레일로
> `michael-han-*` 함수만 호출 허용(역할 편집 불가). 실제 배포명 =
> `michael-han-recipe-text-ai`, `michael-han-recipe-image-ai`. (아래 표/명령의 `recipe-planner-*`는 예시)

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
| `LAMBDA_TEXT_FN` | `michael-han-recipe-text-ai` | 텍스트 함수명(Bedrock)과 일치 |
| `LAMBDA_IMAGE_FN` | `michael-han-recipe-image-ai` | 이미지 함수명(Gemini)과 일치 |
| `HOST` | `0.0.0.0` | 외부 접속 허용 |
| `PORT` | `3000` | (원하면 80) |

> 백엔드엔 AI 키 **불필요**. 텍스트=Bedrock(EC2/Lambda IAM 역할), 이미지=Gemini(이미지 Lambda 자체 키).

### (B) Lambda 환경변수
- **텍스트 `recipe-planner-text-ai` (Bedrock)**: 키 없음. (선택) `BEDROCK_MODEL_ID`
  기본 `us.anthropic.claude-haiku-4-5-20251001-v1:0`. 실행 역할에 `bedrock:InvokeModel` +
  Bedrock 콘솔 모델 액세스 필요. ⚠️ `claude-3-5-haiku-20241022`는 EOL — 살아있는 ID 콘솔 확인.
- **이미지 `recipe-planner-image-ai` (Gemini)**: `GEMINI_API_KEY`=결제 활성화된 키.
  (선택) `GEMINI_IMAGE_MODEL` 기본 `imagen-4.0-generate-001`.

### (C) 프론트 빌드 변수
`packages/frontend/.env.production` → `VITE_API_BASE_URL=http://<EC2주소>:3000`

---

## 2. Lambda 배포 (텍스트=Bedrock, 이미지=Gemini)

```bash
cd packages/lambdas
npm run package        # → dist-bundle/text-ai.zip(~6KB), image-ai.zip(~275KB)
```

### (A) 텍스트 `recipe-planner-text-ai` (Bedrock)
- **콘솔**: 함수 생성 → Node.js 20.x → `text-ai.zip` 업로드 → 핸들러 `index.handler`
  → 제한시간 30초, 메모리 512MB → **환경변수 키 없음**
- **선행**: Bedrock 콘솔에서 Claude 모델 액세스 활성화 + 실행 역할에 `bedrock:InvokeModel`
- **테스트 이벤트**:
  ```json
  {"action":"mealPlan","input":{"preferredIngredients":["두부"],"servings":2,"difficulty":"EASY"}}
  ```
  → 한국어 7일 식단 JSON 이면 성공. (Nova는 한국어 깨짐 → Claude Haiku 권장)

### (B) 이미지 `recipe-planner-image-ai` (Gemini)
- **콘솔**: 함수 생성 → Node.js 20.x → `image-ai.zip` 업로드 → 핸들러 `index.handler`
  → **제한시간 60초**(이미지 10~20초), 메모리 512MB → 환경변수 `GEMINI_API_KEY`(결제 키)
- **로컬 선검증**(AWS 불필요): 루트 `.env`에 `GEMINI_API_KEY` → `npm run test:local -w @recipe-planner/lambdas -- image` → `data:image/png;base64,...`
- **테스트 이벤트**:
  ```json
  {"recipe":{"menuName":"두부김치","servings":2,"ingredients":[{"name":"두부","amount":1,"unit":"모"}],"steps":[{"order":1,"instruction":"부친다"}],"tips":[],"cookTimeMin":15}}
  ```
  → `{"image":"data:image/png;base64,..."}` 이면 성공.

> 함수명이 백엔드 `.env`의 `LAMBDA_TEXT_FN`/`LAMBDA_IMAGE_FN`, 리전이 `AWS_REGION`과 **일치**해야 함.
> 코드 갱신(CLI): `aws lambda update-function-code --function-name <함수명> --zip-file fileb://dist-bundle/<text-ai|image-ai>.zip --region us-east-1`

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

서버를 **상주**시켜야 SSH 터미널을 닫아도 안 죽는다. 두 방식 중 하나 선택.
- **(A) Docker** — 권장. 재시작 정책 하나로 "터미널 종료 + 크래시 + 재부팅" 모두 해결. 아래 4-B.
- **(B) pm2** — Node 프로세스 매니저. 아래 4-A.

둘 다 프로세스 상주만 해결한다. EC2 인스턴스 자체가 stop 되면 멈춘다(→ 그건 ASG/LB 영역).

### 4-A. pm2 방식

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

### 4-B. Docker 방식 (권장)

루트의 `Dockerfile`(멀티스테이지: 워크스페이스 전체 `npm ci` → 백엔드 빌드 → 산출물만 런타임 이미지에)과 `.dockerignore` 사용. `.env`는 이미지에 굽지 않고 실행 시 `--env-file`로 주입.

```bash
# 1) Docker 설치 + 데몬 상주(부팅 자동시작 ★핵심)
sudo dnf install -y docker git
sudo systemctl enable --now docker
sudo usermod -aG docker ec2-user      # 이후 로그아웃→재접속 (또는 newgrp docker)

# 2) 코드 + .env
git clone https://github.com/minjaehan/recipe_planner.git   # 또는: cd recipe_planner && git pull
cd recipe_planner
nano .env                              # 위 1-A 값 (HOST=0.0.0.0, PORT=3000 포함)

# 3) 빌드 & 실행
docker build -t recipe-planner:latest .
docker run -d \
  --name recipe-planner \
  --restart unless-stopped \           # 크래시 재시작 + EC2 재부팅 시 자동 시작
  -p 3000:3000 \
  --env-file ~/recipe_planner/.env \
  recipe-planner:latest
```
- `--restart unless-stopped`: 재부팅·크래시 자동 복구. `docker stop` 한 경우만 안 켜짐.
- 컨테이너는 **EC2 IAM 역할 자격증명을 자동 상속** → `lambda:InvokeFunction` 그대로 동작(.env에 AWS 키 불필요).
- RDS: 브리지 네트워크 아웃바운드는 EC2 ENI로 나가므로 **RDS SG "EC2 SG 허용" 규칙 그대로 유효**.
- 로그/상태: `docker logs -f recipe-planner`, `docker ps`.
- pm2에서 넘어온 경우 포트 충돌 방지: `pm2 delete recipe-backend && pm2 save`.

**코드 갱신 사이클**:
```bash
cd ~/recipe_planner && git pull
docker build -t recipe-planner:latest .
docker stop recipe-planner && docker rm recipe-planner
docker run -d --name recipe-planner --restart unless-stopped -p 3000:3000 --env-file .env recipe-planner:latest
```

> EC2 보안그룹 인바운드 `PORT`(3000) 열기.
> 확인: `curl http://<EC2주소>:3000/api/health` → `{"status":"ok"}`

---

## 5. IAM (Lambda 연결)

- **EC2 인스턴스 역할 `SafeRole-michael.han`** → `lambda:InvokeFunction` (텍스트·이미지 두 함수).
  이 역할은 **가드레일이라 직접 편집 불가**하고, **`michael-han-*` 접두어 함수만** 호출 허용한다.
  → 새 Lambda는 반드시 그 접두어로 생성해야 한다(그러면 별도 정책 추가 없이 invoke됨).
  ```json
  { "Effect":"Allow","Action":"lambda:InvokeFunction",
    "Resource":["arn:aws:lambda:us-east-1:<ACCT>:function:michael-han-recipe-text-ai",
                "arn:aws:lambda:us-east-1:<ACCT>:function:michael-han-recipe-image-ai"] }
  ```
  `.env`엔 AWS 키 넣지 않음(역할이 자동 주입).
- **텍스트 Lambda 실행 역할**: `bedrock:InvokeModel` 필요(+ 콘솔 모델 액세스). 그 외 기본(로그).
- **이미지 Lambda 실행 역할**: 기본 실행 역할(로그)만. Gemini는 외부 HTTPS라 추가 권한 불필요.

### 연결 검증
```bash
curl http://<EC2주소>:3000/api/health
curl -X POST http://<EC2주소>:3000/api/meal-plans \
  -H "Content-Type: application/json" \
  -d '{"preferredIngredients":["두부"],"servings":2,"difficulty":"EASY"}'
# → 7일 식단 JSON 이면 EC2→Lambda(Bedrock)→RDS 저장까지 성공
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
- `AccessDeniedException: ... not authorized to perform: lambda:InvokeFunction on ...:function:<이름>`
  → 그 함수명이 `SafeRole-michael.han`이 허용하는 **`michael-han-*` 접두어**를 벗어남. 역할은 편집 불가이니
  **함수를 `michael-han-recipe-*` 이름으로 다시 만들고**(Lambda는 개명 불가 → 새로 생성) `.env`의
  `LAMBDA_TEXT_FN`/`LAMBDA_IMAGE_FN`을 그 이름으로 맞춘 뒤 컨테이너 재생성.
- 텍스트 Lambda `ResourceNotFoundException: ... end of its life` → 지정한 Bedrock 모델이 EOL.
  `BEDROCK_MODEL_ID`를 현재 살아있는 모델(콘솔 교차리전 추론/모델카탈로그에서 확인)로 교체.
- Nova로 텍스트 시 한국어가 횡설수설 → 모델 능력 문제. `BEDROCK_MODEL_ID`를 Claude Haiku로.
- DB 연결 실패 → RDS SG 3306, `DB_*` 값, `DB_NAME`이 기존 DB인지.
- 프론트 요청이 `localhost`로 감 → `VITE_API_BASE_URL` 없이 빌드됨. 다시 빌드.
- `docker build ... dockerDesktopLinuxEngine ... cannot find the file specified` → Docker 엔진 미실행.
  로컬(Win)은 Docker Desktop 앱 실행, EC2는 `sudo systemctl enable --now docker`.
- `docker: 'docker buildx build' requires 1 argument` → build 명령 **맨 끝의 빌드 컨텍스트 `.`** 누락.
  `docker build -t recipe-planner:latest .` 처럼 끝에 `공백 + .` 필요.
- `docker: open .../.env: no such file or directory` (근데 `ls`엔 보임) → 레포가 중첩됨
  (`~/recipe_planner/recipe_planner`). `--env-file`에 절대경로 대신 **`$PWD/.env`** 사용.
- 컨테이너가 `getaddrinfo ENOTFOUND ...` 로 재시작 반복 → **docker `--env-file`은 dotenv와 달리
  인라인 `#` 주석·값 뒤 공백을 안 뗀다.** `DB_HOST`/`HOST` 값에 주석·공백이 붙어 오염된 것.
  `.env`를 정리: `sed -i -e 's/[[:space:]]\+#.*$//' -e 's/[[:space:]]\+$//' .env`
  후 `docker rm -f recipe-planner` → `docker run ...` 재생성(‐‐env‐file은 생성 시점에만 읽힘).
  검증: `grep -E '^(DB_HOST|HOST|PORT)=' .env | cat -A` → 값 바로 뒤 `$`.
