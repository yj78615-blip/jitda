import type { Metadata } from 'next';
import './globals.css';
import './main.css';
import { AuthProvider } from '@/lib/auth-context';
import UserNav from '@/components/user-nav';

export const metadata: Metadata = {
  title: 'IF — 만약에서 시작되는 창작',
  description: '웹툰과 일러스트를 올리고 감상하세요.',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="ko">
      <body>
        <AuthProvider>
          <div className="global-user-nav"><UserNav /></div>
          {children}
        </AuthProvider>
      </body>
    </html>
  );
}
