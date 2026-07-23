import { useEffect, useState } from 'react';

type Health = 'checking' | 'ok' | 'error';

export default function App() {
  const [health, setHealth] = useState<Health>('checking');

  useEffect(() => {
    fetch('/api/health')
      .then((res) => (res.ok ? res.json() : Promise.reject(res.status)))
      .then((data) => setHealth(data.status === 'ok' ? 'ok' : 'error'))
      .catch(() => setHealth('error'));
  }, []);

  const label: Record<Health, string> = {
    checking: '⏳ 백엔드 확인 중...',
    ok: '✅ 백엔드 연결 정상 (GET /health 200)',
    error: '❌ 백엔드 연결 실패',
  };

  return (
    <main style={{ fontFamily: 'sans-serif', padding: '2rem' }}>
      <h1>🍽️ 레시피 플래너</h1>
      <p>{label[health]}</p>
    </main>
  );
}
