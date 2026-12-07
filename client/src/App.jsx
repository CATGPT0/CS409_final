import { lazy, Suspense } from 'react';
import { Route, Routes } from 'react-router-dom';
import Layout from './components/Layout.jsx';
import { PageLoading } from './components/Spinner.jsx';
import Find from './pages/Find.jsx';
import MyBookings from './pages/MyBookings.jsx';
import Waitlist from './pages/Waitlist.jsx';
import NotFound from './pages/NotFound.jsx';

// Loaded only in development; Vite drops it from the production bundle.
const DevComponents = import.meta.env.DEV ? lazy(() => import('./pages/DevComponents.jsx')) : null;

// Routes: SPEC §12.1. Pages not built yet fall through to NotFound.
// TODO(T1.7): /login, /register, /verify-email; wrap app pages in <ProtectedRoute>.
// TODO(T1.9): /rooms/:id   TODO(T1.11): /checkin/:roomId   TODO(T3.2): /staff
export default function App() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<Find />} />
        <Route path="bookings" element={<MyBookings />} />
        <Route path="waitlist" element={<Waitlist />} />
        {DevComponents && (
          <Route
            path="dev/components"
            element={
              <Suspense fallback={<PageLoading />}>
                <DevComponents />
              </Suspense>
            }
          />
        )}
        <Route path="*" element={<NotFound />} />
      </Route>
    </Routes>
  );
}
