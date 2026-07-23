// 번들 결과를 zip 으로 묶는다 → dist-bundle/text-ai.zip
// aws lambda update-function-code --zip-file fileb://... 로 업로드.
import AdmZip from 'adm-zip';
import { existsSync } from 'fs';
import { resolve } from 'path';

const js = resolve('dist-bundle/text', 'index.js');
if (!existsSync(js)) {
  console.error(`❌ ${js} 없음 — 먼저 npm run bundle 실행`);
  process.exit(1);
}
const zip = new AdmZip();
zip.addLocalFile(js); // zip 루트에 index.js
const out = resolve('dist-bundle', 'text-ai.zip');
zip.writeZip(out);
console.log(`✅ ${out}`);
