import { useEffect, Suspense, lazy } from 'react';
import { BrowserRouter, Routes, Route } from 'react-router-dom';
import { Toaster } from 'react-hot-toast';
import { useAuthStore } from '@core/stores/authStore';
import { useDestinationStore } from '@core/stores/destinationStore';
import { useCurrencyStore } from '@core/stores/currencyStore';
import { useThemeStore } from '@core/stores/themeStore';
import Layout from '@shared/components/Layout';
import ErrorBoundary from '@shared/components/ErrorBoundary';
import { PageLoader } from '@shared/components/Loading';
import { ProtectedRoute, AdminRoute, GuestRoute } from '@shared/components/RouteGuards';

// Lazy-loaded feature pages for optimal code splitting
const Home = lazy(() => import('@features/home/Home'));
const Tours = lazy(() => import('@features/tours/Tours'));
const TourDetail = lazy(() => import('@features/tours/TourDetail'));
const Login = lazy(() => import('@features/auth/Login'));
const Register = lazy(() => import('@features/auth/Register'));
const Profile = lazy(() => import('@features/profile/Profile'));
const MyBookings = lazy(() => import('@features/profile/MyBookings'));
const CheckoutPage = lazy(() => import('@features/checkout/CheckoutPage'));
const BookingDetail = lazy(() => import('@features/bookings/BookingDetail'));
const Wishlist = lazy(() => import('@features/profile/Wishlist'));
const About = lazy(() => import('@features/about/About'));
const Contact = lazy(() => import('@features/contact/Contact'));
const Gallery = lazy(() => import('@features/gallery/Gallery'));
const AdminDashboard = lazy(() => import('@features/admin/AdminDashboard'));
const NotFound = lazy(() => import('@features/not-found/NotFound'));

export default function App() {
  const initAuth = useAuthStore((s) => s.init);
  const subscribeToTours = useDestinationStore((s) => s.subscribeToTours);
  const subscribeToReviews = useDestinationStore((s) => s.subscribeToReviews);
  const fetchCountries = useDestinationStore((s) => s.fetchCountries);
  const cleanupDestinations = useDestinationStore((s) => s.cleanup);
  const fetchRates = useCurrencyStore((s) => s.fetchRates);
  const theme = useThemeStore((s) => s.theme);

  useEffect(() => {
    const unsubAuth = initAuth();
    subscribeToTours();
    subscribeToReviews();
    fetchCountries();
    fetchRates();

    return () => {
      if (typeof unsubAuth === 'function') unsubAuth();
      cleanupDestinations();
    };
  }, [initAuth, subscribeToTours, subscribeToReviews, fetchCountries, cleanupDestinations, fetchRates]);

  return (
    <ErrorBoundary>
      <BrowserRouter>
        <Toaster
          position="top-right"
          toastOptions={{
            style:
              theme === 'dark'
                ? {
                    background: '#1b1815',
                    color: '#f4efe6',
                    border: '1px solid rgba(244,239,230,0.12)',
                    borderRadius: '14px',
                  }
                : {
                    background: '#fbf9f4',
                    color: '#181613',
                    border: '1px solid rgba(24,22,19,0.12)',
                    borderRadius: '14px',
                    boxShadow: '0 10px 28px -10px rgba(24,22,19,0.18)',
                  },
          }}
        />
        <Suspense fallback={<PageLoader />}>
          <Routes>
            <Route element={<Layout />}>
              <Route path="/" element={<Home />} />
              <Route path="/tours" element={<Tours />} />
              <Route path="/tours/:id" element={<TourDetail />} />
              <Route path="/about" element={<About />} />
              <Route path="/contact" element={<Contact />} />
              <Route path="/gallery" element={<Gallery />} />

              {/* Guest-only Auth Routes */}
              <Route
                path="/login"
                element={
                  <GuestRoute>
                    <Login />
                  </GuestRoute>
                }
              />
              <Route
                path="/register"
                element={
                  <GuestRoute>
                    <Register />
                  </GuestRoute>
                }
              />

              {/* Authenticated User Routes */}
              <Route
                path="/profile"
                element={
                  <ProtectedRoute>
                    <Profile />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/bookings"
                element={
                  <ProtectedRoute>
                    <MyBookings />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/checkout/:tourId"
                element={
                  <ProtectedRoute>
                    <CheckoutPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/bookings/:bookingId"
                element={
                  <ProtectedRoute>
                    <BookingDetail />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/wishlist"
                element={
                  <ProtectedRoute>
                    <Wishlist />
                  </ProtectedRoute>
                }
              />

              {/* Admin-only Route */}
              <Route
                path="/admin"
                element={
                  <AdminRoute>
                    <AdminDashboard />
                  </AdminRoute>
                }
              />

              {/* Catch-all 404 */}
              <Route path="*" element={<NotFound />} />
            </Route>
          </Routes>
        </Suspense>
      </BrowserRouter>
    </ErrorBoundary>
  );
}
