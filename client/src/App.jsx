import { lazy, Suspense } from 'react';
import { Route, Routes } from 'react-router-dom';
import Layout from './components/Layout.jsx';
import ProtectedRoute, { GuestOnlyRoute } from './components/ProtectedRoute.jsx';
import { PageLoading } from './components/Spinner.jsx';
import Find from './pages/Find.jsx';
import RoomDetail from './pages/RoomDetail.jsx';
import MyBookings from './pages/MyBookings.jsx';
import CheckIn from './pages/CheckIn.jsx';
import Waitlist from './pages/Waitlist.jsx';
import Staff from './pages/Staff.jsx';
import Login from './pages/Login.jsx';
import Register from './pages/Register.jsx';
import VerifyEmail from './pages/VerifyEmail.jsx';
import NotFound from './pages/NotFound.jsx';

// Loaded only in development; Vite drops it from the production bundle.
const DevComponents = import.meta.env.DEV ? lazy(() => import('./pages/DevComponents.jsx')) : null;

// Routes: SPEC §12.1.
export default function App() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route element={<GuestOnlyRoute />}>
          <Route path="login" element={<Login />} />
          <Route path="register" element={<Register />} />
        </Route>
        <Route path="verify-email" element={<VerifyEmail />} />

        <Route element={<ProtectedRoute />}>
          <Route index element={<Find />} />
          <Route path="rooms/:id" element={<RoomDetail />} />
          <Route path="bookings" element={<MyBookings />} />
          <Route path="waitlist" element={<Waitlist />} />
          <Route path="checkin/:roomId" element={<CheckIn />} />
        </Route>

        <Route element={<ProtectedRoute role="staff" />}>
          <Route path="staff" element={<Staff />} />
        </Route>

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
