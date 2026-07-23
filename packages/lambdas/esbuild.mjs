// 텍스트 핸들러를 단일 파일로 번들 → dist-bundle/text/index.js
// @google/genai 는 번들에 포함, @aws-sdk/* 는 Lambda 런타임(Node 18+) 제공이라 external.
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
