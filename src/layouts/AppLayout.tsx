import { type ReactNode } from 'react';
import { AppShell } from '../components/AppShell';

export function AppLayout({
  title,
  actions,
  children,
}: {
  title: string;
  actions?: ReactNode;
  children: ReactNode;
}) {
  return (
    <AppShell title={title} actions={actions}>
      {children}
    </AppShell>
  );
}
