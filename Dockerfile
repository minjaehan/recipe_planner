# syntax=docker/dockerfile:1

# ============================================================
# Recipe Planner — backend (NestJS) 컨테이너
# 모노레포(npm workspaces)라 루트에서 빌드한다.
#   docker build -t recipe-api:latest .
# ============================================================

# ---------- build 스테이지 ----------
FROM node:20-alpine AS build
WORKDIR /app

# 소스 전체 복사 (node_modules/dist/.env 는 .dockerignore 로 제외)
COPY . .

# 워크스페이스 전체 의존성 설치(dev 포함 — 빌드에 nest-cli/tsc 필요)
RUN npm ci

# 백엔드만 빌드 → packages/backend/dist
RUN npm run build -w @recipe-planner/backend

# ---------- runtime 스테이지 ----------
FROM node:20-alpine AS runtime
WORKDIR /app

ENV NODE_ENV=production
# 컨테이너는 외부에서 접속해야 하므로 루프백이 아닌 0.0.0.0 바인딩
ENV HOST=0.0.0.0
ENV PORT=3000

# 설치된 node_modules(워크스페이스 심볼릭 링크 포함)와 빌드 산출물 복사
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/packages/shared ./packages/shared
COPY --from=build /app/packages/backend/package.json ./packages/backend/package.json
COPY --from=build /app/packages/backend/dist ./packages/backend/dist

EXPOSE 3000
WORKDIR /app/packages/backend
CMD ["node", "dist/main.js"]
