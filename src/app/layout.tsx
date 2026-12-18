import type { Metadata } from 'next';
import './globals.css';
import { ToastProvider } from '@/components/ToastProvider';
import { DashboardShell } from '@/components/DashboardShell';

export const metadata: Metadata = {
  title: 'Songthaew Chiangmai — เจ้าหน้าที่สหกรณ์',
  description:
    'ระบบจัดการสายรถ จุดจอด คนขับ และติดตามรถสองแถวเชียงใหม่แบบเรียลไทม์สำหรับเจ้าหน้าที่สหกรณ์',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="th" className="h-full antialiased">
      <body className="min-h-full">
        <ToastProvider>
          <DashboardShell>{children}</DashboardShell>
        </ToastProvider>
      </body>
    </html>
  );
}
