import { Loading } from '@carbon/react';
import { BrowserRouter, Navigate, Outlet, Route, Routes, useLocation } from 'react-router';
import { AuthProvider, useAuth } from './auth.js';
import { AppHeader } from './pages/app-header.js';
import { LoginPage } from './pages/login-page.js';
import { PatientSummaryPage } from './pages/patient-summary-page.js';
import { SearchPage } from './pages/search-page.js';

function RequireLogin() {
  const { state } = useAuth();
  const location = useLocation();
  if (state.status === 'checking') return <Loading withOverlay={false} description="Loading" />;
  if (state.status === 'loggedOut') {
    return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />;
  }
  return (
    <>
      <AppHeader user={state.user} />
      <main className="o4-main">
        <Outlet />
      </main>
    </>
  );
}

export function App() {
  return (
    <AuthProvider>
      <BrowserRouter basename="/o4">
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route element={<RequireLogin />}>
            <Route index element={<SearchPage />} />
            <Route path="/patient/:uuid" element={<PatientSummaryPage />} />
          </Route>
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}
