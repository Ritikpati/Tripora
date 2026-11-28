import { Navigate, Route, Routes } from 'react-router-dom';
import { PublicLayout, RequireAdmin, RequireUser } from './components/Layout';
import Home from './pages/Home';
import Packages from './pages/Packages';
import PackageDetails from './pages/PackageDetails';
import { About, Contact, NotFound, Privacy, Terms } from './pages/Static';
import { AdminLogin, ForgotPassword, Login, Register } from './pages/AuthPages';
import BookingForm from './pages/Booking';
import Payment from './pages/Payment';
import Dashboard from './pages/Dashboard';
import BookingDetails from './pages/BookingDetails';
import AdminLayout from './pages/admin/AdminLayout';
import Overview from './pages/admin/Overview';
import AdminPackages from './pages/admin/Packages';
import AdminBookings from './pages/admin/Bookings';
import AdminUsers from './pages/admin/Users';
import AdminPayments from './pages/admin/Payments';
import AdminRefunds from './pages/admin/Refunds';
import AdminReports from './pages/admin/Reports';

export default function App() {
  return (
    <Routes>
      <Route element={<PublicLayout />}>
        <Route path="/" element={<Home />} />
        <Route path="/packages" element={<Packages />} />
        <Route path="/packages/:packageId" element={<PackageDetails />} />
        <Route path="/about" element={<About />} />
        <Route path="/contact" element={<Contact />} />
        <Route path="/privacy" element={<Privacy />} />
        <Route path="/terms" element={<Terms />} />
        <Route path="/login" element={<Login />} />
        <Route path="/register" element={<Register />} />
        <Route path="/forgot-password" element={<ForgotPassword kind="user" />} />
        <Route element={<RequireUser />}>
          <Route path="/dashboard" element={<Dashboard />} />
          <Route path="/book/:packageId" element={<BookingForm />} />
          <Route path="/payment/:bookingId" element={<Payment />} />
          <Route path="/bookings/:bookingId" element={<BookingDetails />} />
        </Route>
        <Route path="*" element={<NotFound />} />
      </Route>

      <Route path="/admin/login" element={<AdminLogin />} />
      <Route path="/admin/forgot-password" element={<ForgotPassword kind="admin" />} />
      <Route path="/admin" element={<RequireAdmin />}>
        <Route element={<AdminLayout />}>
          <Route index element={<Overview />} />
          <Route path="packages" element={<AdminPackages />} />
          <Route path="bookings" element={<AdminBookings />} />
          <Route path="users" element={<AdminUsers />} />
          <Route path="payments" element={<AdminPayments />} />
          <Route path="refunds" element={<AdminRefunds />} />
          <Route path="reports" element={<AdminReports />} />
          <Route path="*" element={<Navigate to="/admin" replace />} />
        </Route>
      </Route>
    </Routes>
  );
}
