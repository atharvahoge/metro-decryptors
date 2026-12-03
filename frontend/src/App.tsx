import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { AppProvider } from './app/AppContext';
import { Layout } from './components/Layout';
import { AdminConsolePage } from './pages/AdminConsolePage';
import { AiAssistantPage } from './pages/AiAssistantPage';
import { AnalyticsPage } from './pages/AnalyticsPage';
import { CaregiverCardPage } from './pages/CaregiverCardPage';
import { DashboardPage } from './pages/DashboardPage';
import { IncidentReportPage } from './pages/IncidentReportPage';
import { JourneyPlannerPage } from './pages/JourneyPlannerPage';
import { StationExplorerPage } from './pages/StationExplorerPage';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
});

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <AppProvider>
        <BrowserRouter
          future={{
            v7_startTransition: true,
            v7_relativeSplatPath: true,
          }}
        >
          <Layout>
            <Routes>
              <Route path="/" element={<DashboardPage />} />
              <Route path="/plan" element={<JourneyPlannerPage />} />
              <Route path="/explorer" element={<StationExplorerPage />} />
              <Route path="/report" element={<IncidentReportPage />} />
              <Route path="/assistant" element={<AiAssistantPage />} />
              <Route path="/admin" element={<AdminConsolePage />} />
              <Route path="/analytics" element={<AnalyticsPage />} />
              <Route path="/caregiver/:token" element={<CaregiverCardPage />} />
            </Routes>
          </Layout>
        </BrowserRouter>
      </AppProvider>
    </QueryClientProvider>
  );
}

export default App;

