import {
  Injectable,
  InternalServerErrorException,
  Logger,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  InvokeCommand,
  LambdaClient,
} from '@aws-sdk/client-lambda';

/**
 * NestJS(EC2) → Lambda 동기 호출(RequestResponse) 공통 헬퍼.
 * 단계 2: AI 로직은 Lambda 로 이동, EC2 는 오케스트레이션만 담당.
 */
@Injectable()
export class LambdaInvoker {
  private readonly logger = new Logger(LambdaInvoker.name);
  private readonly client: LambdaClient;

  constructor(config: ConfigService) {
    const region = config.get<string>('AWS_REGION') ?? 'ap-northeast-2';
    // 자격증명은 기본 제공자 체인 (env / ~/.aws / EC2 인스턴스 역할)
    this.client = new LambdaClient({ region });
  }

  async invoke<T>(functionName: string, payload: unknown): Promise<T> {
    let res;
    try {
      res = await this.client.send(
        new InvokeCommand({
          FunctionName: functionName,
          InvocationType: 'RequestResponse',
          Payload: Buffer.from(JSON.stringify(payload)),
        }),
      );
    } catch (err) {
      this.logger.error(`Lambda invoke 실패 (${functionName})`, err as Error);
      throw new InternalServerErrorException(
        'AI 처리에 실패했습니다. (Lambda 호출 실패 — 함수명/권한 확인)',
      );
    }

    const text = res.Payload
      ? Buffer.from(res.Payload).toString('utf-8')
      : '';
    let parsed: unknown;
    try {
      parsed = text ? JSON.parse(text) : null;
    } catch {
      throw new InternalServerErrorException('AI 응답 파싱에 실패했습니다.');
    }

    // Lambda 핸들러가 throw 하면 FunctionError 세팅 + payload 에 errorMessage
    if (res.FunctionError) {
      const msg =
        (parsed as { errorMessage?: string })?.errorMessage ?? 'Lambda 오류';
      this.logger.error(`Lambda 함수 오류 (${functionName}): ${msg}`);
      throw new InternalServerErrorException(`AI 처리 오류: ${msg}`);
    }

    return parsed as T;
  }
}
