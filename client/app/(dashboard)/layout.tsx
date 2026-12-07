import type { ReactNode } from 'react';
import { AuthGate } from '@/components/auth/AuthGate';
import { DashboardShell } from '@/components/layout/DashboardShell';

export default function DashboardLayout({ children }: Readonly<{ children: ReactNode }>) {
  return <AuthGate><DashboardShell>{children}</DashboardShell></AuthGate>;
}
