import type { Metadata } from 'next';
import './globals.css';
import './main.css';
import { AuthProvider } from '@/lib/auth-context';
import UserNav from '@/components/user-nav';

export const metadata: Metadata = {
  title: 'IF — 만약에서 시작되는 창작',
  description: '웹툰·일러스트·소설을 올리고, 마음에 드는 작가에게 바로 의뢰하세요.',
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
