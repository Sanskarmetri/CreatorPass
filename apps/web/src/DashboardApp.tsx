import { BrowserRouter, HashRouter, Navigate, Route, Routes } from 'react-router-dom';
import { DashboardProvider } from '@/context/DashboardContext';
import type { DashboardDataAdapter } from '@/lib/dataAdapter';
import { SidebarLayout } from '@/components/layout/SidebarLayout';
import { OverviewPage } from '@/pages/OverviewPage';
import { ViewingHistoryPage } from '@/pages/ViewingHistoryPage';
import { ChannelsPage } from '@/pages/ChannelsPage';
import { VideosPage } from '@/pages/VideosPage';
import { MonthlyReportsPage } from '@/pages/MonthlyReportsPage';
import { PrivacyPermissionsPage } from '@/pages/PrivacyPermissionsPage';
import { CreatorPortalPage } from '@/pages/CreatorPortalPage';
import { SettingsPage } from '@/pages/SettingsPage';

export function AppRoutes() {
  return (
    <SidebarLayout>
      <Routes>
        <Route path="/" element={<OverviewPage />} />
        <Route path="/history" element={<ViewingHistoryPage />} />
        <Route path="/channels" element={<ChannelsPage />} />
        <Route path="/videos" element={<VideosPage />} />
        <Route path="/reports" element={<MonthlyReportsPage />} />
        <Route path="/privacy" element={<PrivacyPermissionsPage />} />
        <Route path="/creator" element={<CreatorPortalPage />} />
        <Route path="/settings" element={<SettingsPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </SidebarLayout>
  );
}

export function CreatorPassDashboard({
  adapter,
  routerType = 'browser',
}: {
  adapter?: DashboardDataAdapter;
  routerType?: 'browser' | 'hash';
}) {
  const Router = routerType === 'hash' ? HashRouter : BrowserRouter;
  return (
    <DashboardProvider adapter={adapter}>
      <Router>
        <AppRoutes />
      </Router>
    </DashboardProvider>
  );
}
