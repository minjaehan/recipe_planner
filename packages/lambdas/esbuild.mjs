// 두 핸들러를 각각 단일 파일로 번들 → dist-bundle/{text,image}/index.js
// @google/genai 는 번들에 포함, @aws-sdk/* 는 Lambda 런타임(Node 18+) 제공이라 external.
import { build } from 'esbuild';

const shared = {
  bundle: true,
  platform: 'node',
  target: 'node20',
  format: 'cjs',
  external: ['@aws-sdk/*'],
  minify: false,
  sourcemap: false,
};

await build({
  ...shared,
  entryPoints: { index: 'src/text-handler.ts' },
  outdir: 'dist-bundle/text',
});

await build({
  ...shared,
  entryPoints: { index: 'src/image-handler.ts' },
  outdir: 'dist-bundle/image',
});

console.log('✅ 번들 완료: dist-bundle/text/index.js, dist-bundle/image/index.js');
console.log('   Lambda 핸들러 경로: index.handler');
