// 번들 결과를 각각 zip 으로 묶는다 → dist-bundle/text-ai.zip, image-ai.zip
// aws lambda update-function-code --zip-file fileb://... 로 업로드.
import AdmZip from 'adm-zip';
import { existsSync } from 'fs';
import { resolve } from 'path';

for (const [name, dir] of [
  ['text-ai', 'dist-bundle/text'],
  ['image-ai', 'dist-bundle/image'],
]) {
  const js = resolve(dir, 'index.js');
  if (!existsSync(js)) {
    console.error(`❌ ${js} 없음 — 먼저 npm run bundle 실행`);
    process.exit(1);
  }
  const zip = new AdmZip();
  zip.addLocalFile(js); // zip 루트에 index.js
  const out = resolve('dist-bundle', `${name}.zip`);
  zip.writeZip(out);
  console.log(`✅ ${out}`);
}
