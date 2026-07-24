// 텍스트 핸들러를 단일 파일로 번들 → dist-bundle/text/index.js
// 텍스트=Bedrock 으로 전환 후 @aws-sdk/* 만 쓰며, 이는 Lambda 런타임(Node 20) 제공이라 external.
// (@google/genai 는 텍스트 핸들러에서 더 이상 import 안 함 → 번들에 미포함)
import { build } from 'esbuild';

await build({
  bundle: true,
  platform: 'node',
  target: 'node20',
  format: 'cjs',
  external: ['@aws-sdk/*'],
  minify: false,
  sourcemap: false,
  entryPoints: { index: 'src/text-handler.ts' },
  outdir: 'dist-bundle/text',
});

console.log('✅ 번들 완료: dist-bundle/text/index.js  (핸들러: index.handler)');
