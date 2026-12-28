import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { CreatorPassDashboard } from '@/DashboardApp';
import { createExtensionDataAdapter } from './adapter';
import '@ext/styles.css';

const adapter = createExtensionDataAdapter();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <CreatorPassDashboard adapter={adapter} routerType="hash" />
  </StrictMode>,
);
