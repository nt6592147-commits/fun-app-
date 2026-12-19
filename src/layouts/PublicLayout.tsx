import { type ReactNode } from 'react';
import { PublicHeader } from '../components/PublicHeader';

export function PublicLayout({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-screen bg-[#FAF9FC] dark:bg-[#0D0B14] text-[#141122] dark:text-[#F4F2FA] flex flex-col">
      <PublicHeader />
      <main className="flex-1">{children}</main>
    </div>
  );
}
