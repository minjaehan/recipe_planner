import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { ValidationPipe } from '@nestjs/common';
import { AppModule } from './app.module';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);

  // 프론트(S3/Vite dev)에서의 호출 허용
  app.enableCors();

  // 모든 라우트에 /api 프리픽스 → 프론트는 dev·prod 모두 `${BASE}/api/...` 로 통일 호출
  app.setGlobalPrefix('api');

  // DTO 검증 전역 적용 (단계 1에서 입력 검증에 사용)
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      transform: true,
    }),
  );

  const port = Number(process.env.PORT) || 3000;
  const host = process.env.HOST || '127.0.0.1';
  // 로컬은 루프백(127.0.0.1)으로 바인딩. 배포(EC2)에서는 HOST=0.0.0.0 으로 오버라이드.
  await listenWithRetry(app, port, host);
  console.log(`[backend] listening on http://${host}:${port}`);
}

/**
 * 이 Windows + Node 환경은 listen 이 간헐적으로 EFAULT(errno -4074)를 내는
 * libuv 버그가 있어, EFAULT 일 때만 짧게 재시도한다. (다른 에러는 즉시 throw)
 */
async function listenWithRetry(
  app: Awaited<ReturnType<typeof NestFactory.create>>,
  port: number,
  host: string,
  attempts = 5,
): Promise<void> {
  for (let i = 1; i <= attempts; i++) {
    try {
      await app.listen(port, host);
      return;
    } catch (err) {
      const code = (err as NodeJS.ErrnoException).code;
      if (code === 'EFAULT' && i < attempts) {
        console.warn(`[backend] listen EFAULT (시도 ${i}/${attempts}) → 재시도`);
        await new Promise((r) => setTimeout(r, 300));
        continue;
      }
      throw err;
    }
  }
}

bootstrap();
