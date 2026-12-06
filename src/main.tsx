import { lazy, StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Route, Routes } from 'react-router';
import '@fontsource-variable/red-hat-display';
import '@fontsource-variable/red-hat-text';
import './styles/base.css';
import './styles/pages.css';
import { SessionProvider } from './lib/session';
import Layout from './components/Layout';
import Home from './pages/Home';

const page = <T,>(f: () => Promise<T>, name: keyof T) => lazy(() => f().then((m) => ({ default: m[name] as React.ComponentType })));
const Search = lazy(() => import('./pages/Search'));
const Stay = lazy(() => import('./pages/Stay'));
const Book = lazy(() => import('./pages/Book'));
const Auth = lazy(() => import('./pages/Auth'));
const About = lazy(() => import('./pages/About'));
const NotFound = lazy(() => import('./pages/NotFound'));
const Trips = page(() => import('./pages/Trips'), 'Trips');
const Trip = page(() => import('./pages/Trip'), 'Trip');
const Saved = page(() => import('./pages/Personal'), 'Saved');
const Notifications = page(() => import('./pages/Personal'), 'Notifications');
const Account = page(() => import('./pages/Account'), 'Account');
const HostOverview = page(() => import('./pages/Host'), 'HostOverview');
const HostListings = page(() => import('./pages/Host'), 'HostListings');
const HostReviews = page(() => import('./pages/Host'), 'HostReviews');
const ListingEdit = page(() => import('./pages/ListingEdit'), 'ListingEdit');
const HostBookings = page(() => import('./pages/HostBookings'), 'HostBookings');
const HostBooking = page(() => import('./pages/HostBookings'), 'HostBooking');
const AdminOverview = page(() => import('./pages/Admin'), 'AdminOverview');
const AdminListings = page(() => import('./pages/Admin'), 'AdminListings');
const AdminBookings = page(() => import('./pages/Admin'), 'AdminBookings');
const AdminUsers = page(() => import('./pages/AdminMore'), 'AdminUsers');
const AdminReviews = page(() => import('./pages/AdminMore'), 'AdminReviews');
const AdminPromos = page(() => import('./pages/AdminMore'), 'AdminPromos');
const AdminAudit = page(() => import('./pages/AdminMore'), 'AdminAudit');

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <SessionProvider>
        <Routes>
          <Route element={<Layout />}>
            <Route index element={<Home />} />
            <Route path="search" element={<Search />} />
            <Route path="stays/:id" element={<Stay />} />
            <Route path="book" element={<Book />} />
            <Route path="about" element={<About />} />
            <Route path="login" element={<Auth mode="login" />} />
            <Route path="signup" element={<Auth mode="signup" />} />
            <Route path="forgot" element={<Auth mode="forgot" />} />
            <Route path="reset/:token" element={<Auth mode="reset" />} />
            <Route path="trips" element={<Trips />} />
            <Route path="trips/:id" element={<Trip />} />
            <Route path="saved" element={<Saved />} />
            <Route path="notifications" element={<Notifications />} />
            <Route path="account" element={<Account />} />
            <Route path="host" element={<HostOverview />} />
            <Route path="host/listings" element={<HostListings />} />
            <Route path="host/listings/new" element={<ListingEdit />} />
            <Route path="host/listings/:id" element={<ListingEdit />} />
            <Route path="host/bookings" element={<HostBookings />} />
            <Route path="host/bookings/:id" element={<HostBooking />} />
            <Route path="host/reviews" element={<HostReviews />} />
            <Route path="admin" element={<AdminOverview />} />
            <Route path="admin/listings" element={<AdminListings />} />
            <Route path="admin/bookings" element={<AdminBookings />} />
            <Route path="admin/users" element={<AdminUsers />} />
            <Route path="admin/reviews" element={<AdminReviews />} />
            <Route path="admin/promos" element={<AdminPromos />} />
            <Route path="admin/audit" element={<AdminAudit />} />
            <Route path="*" element={<NotFound />} />
          </Route>
        </Routes>
      </SessionProvider>
    </BrowserRouter>
  </StrictMode>,
);
