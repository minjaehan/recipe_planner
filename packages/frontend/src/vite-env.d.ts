/// <reference types="vite/client" />

interface ImportMetaEnv {
  // prod(S3) 빌드 시 주입하는 백엔드(EC2) 절대 주소. dev 에서는 비워둠(프록시 사용).
  readonly VITE_API_BASE_URL?: string;
}
interface ImportMeta {
  readonly env: ImportMetaEnv;
}
