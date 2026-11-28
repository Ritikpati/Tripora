import { useState } from 'react';
import { Link, NavLink, Navigate, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from './AuthContext';
import { Spinner } from './ui';

const links = [
  { to: '/', label: 'Home', end: true },
  { to: '/packages', label: 'Packages' },
  { to: '/about', label: 'About Us' },
  { to: '/contact', label: 'Contact' },
];

export function Logo({ light = false }) {
  return (
    <Link to="/" className="flex items-center gap-2 text-xl font-extrabold tracking-tight">
      <span className="grid h-9 w-9 place-items-center rounded-xl bg-brand-600 text-white shadow">✈</span>
      <span className={light ? 'text-white' : 'text-brand-800'}>Travel<span className="text-sun-500">Mate</span></span>
    </Link>
  );
}

export function Navbar() {
  const { user, logoutUser } = useAuth();
  const [open, setOpen] = useState(false);
  const navigate = useNavigate();
  const cls = ({ isActive }) => `rounded-full px-3 py-1.5 text-sm font-medium transition ${isActive ? 'bg-brand-50 text-brand-700' : 'text-slate-600 hover:text-brand-700'}`;
  return (
    <header className="sticky top-0 z-40 border-b border-slate-100 bg-white/90 backdrop-blur">
      <div className="container-x flex h-16 items-center justify-between">
        <Logo />
        <nav className="hidden items-center gap-1 md:flex" aria-label="Main">
          {links.map((l) => <NavLink key={l.to} to={l.to} end={l.end} className={cls}>{l.label}</NavLink>)}
        </nav>
        <div className="hidden items-center gap-2 md:flex">
          {user ? (
            <>
              <Link to="/dashboard" className="btn-outline btn-sm">Dashboard</Link>
              <button className="btn-ghost btn-sm" onClick={() => { logoutUser(); navigate('/'); }}>Logout</button>
            </>
          ) : (
            <>
              <Link to="/login" className="btn-outline btn-sm">Login</Link>
              <Link to="/register" className="btn-primary btn-sm">Register</Link>
            </>
          )}
        </div>
        <button className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 md:hidden" aria-label="Toggle menu" aria-expanded={open} onClick={() => setOpen(!open)}>
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">{open ? <path d="M6 6l12 12M18 6L6 18" /> : <path d="M4 7h16M4 12h16M4 17h16" />}</svg>
        </button>
      </div>
      {open ? (
        <div className="border-t border-slate-100 bg-white px-4 pb-4 md:hidden animate-fadeIn" onClick={() => setOpen(false)}>
          <nav className="flex flex-col gap-1 py-2">{links.map((l) => <NavLink key={l.to} to={l.to} end={l.end} className={cls}>{l.label}</NavLink>)}</nav>
          <div className="flex gap-2">
            {user ? (
              <>
                <Link to="/dashboard" className="btn-outline flex-1">Dashboard</Link>
                <button className="btn-ghost flex-1" onClick={() => { logoutUser(); navigate('/'); }}>Logout</button>
              </>
            ) : (
              <>
                <Link to="/login" className="btn-outline flex-1">Login</Link>
                <Link to="/register" className="btn-primary flex-1">Register</Link>
              </>
            )}
          </div>
        </div>
      ) : null}
    </header>
  );
}

const Social = ({ label, d }) => (
  <a href="#!" aria-label={label} onClick={(e) => e.preventDefault()} className="grid h-9 w-9 place-items-center rounded-full bg-white/10 transition hover:bg-sun-500">
    <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><path d={d} /></svg>
  </a>
);

export function Footer() {
  return (
    <footer className="mt-16 bg-slate-900 text-slate-300">
      <div className="container-x grid gap-10 py-12 sm:grid-cols-2 lg:grid-cols-4">
        <div>
          <Logo light />
          <p className="mt-4 text-sm leading-relaxed text-slate-400">Tripora – Explore the World. We craft memorable journeys across India and beyond, with transparent pricing and 24/7 support.</p>
          <div className="mt-4 flex gap-2">
            <Social label="Facebook" d="M13.5 22v-8h2.7l.5-3.2h-3.2V8.7c0-.9.4-1.7 1.8-1.7h1.5V4.2S15.5 4 14.3 4C11.9 4 10.3 5.4 10.3 8v2.8H7.5V14h2.8v8z" />
            <Social label="Instagram" d="M12 7a5 5 0 100 10 5 5 0 000-10zm0 8.2A3.2 3.2 0 1112 8.8a3.2 3.2 0 010 6.4zM17.3 5.5a1.2 1.2 0 100 2.4 1.2 1.2 0 000-2.4zM7.5 2h9A5.5 5.5 0 0122 7.5v9a5.5 5.5 0 01-5.5 5.5h-9A5.5 5.5 0 012 16.5v-9A5.5 5.5 0 017.5 2zm0 1.8A3.7 3.7 0 003.8 7.5v9a3.7 3.7 0 003.7 3.7h9a3.7 3.7 0 003.7-3.7v-9a3.7 3.7 0 00-3.7-3.7z" />
            <Social label="X (Twitter)" d="M17.8 3h3L14.2 10.5 22 21h-6.1l-4.8-6.3L5.6 21h-3l7-8L2.2 3h6.2l4.3 5.8zm-1.1 16.2h1.7L7.5 4.7H5.7z" />
            <Social label="YouTube" d="M21.6 7.2a2.5 2.5 0 00-1.8-1.8C18.2 5 12 5 12 5s-6.2 0-7.8.4A2.5 2.5 0 002.4 7.2C2 8.8 2 12 2 12s0 3.2.4 4.8a2.5 2.5 0 001.8 1.8C5.8 19 12 19 12 19s6.2 0 7.8-.4a2.5 2.5 0 001.8-1.8c.4-1.6.4-4.8.4-4.8s0-3.2-.4-4.8zM10 15V9l5.2 3z" />
          </div>
        </div>
        <div>
          <h4 className="mb-3 font-semibold text-white">Quick Links</h4>
          <ul className="space-y-2 text-sm">
            {[['/', 'Home'], ['/packages', 'Packages'], ['/about', 'About Us'], ['/contact', 'Contact'], ['/login', 'Login'], ['/register', 'Register']].map(([to, l]) => <li key={to}><Link className="hover:text-white" to={to}>{l}</Link></li>)}
          </ul>
        </div>
        <div>
          <h4 className="mb-3 font-semibold text-white">Contact Details</h4>
          <ul className="space-y-2 text-sm text-slate-400">
            <li>📍 Hitech City, Hyderabad, Telangana, India</li>
            <li>📞 +91 98765 43210</li>
            <li>✉️ support@tripora.example</li>
            <li>🕒 Support available 24/7</li>
          </ul>
        </div>
        <div>
          <h4 className="mb-3 font-semibold text-white">Legal</h4>
          <ul className="space-y-2 text-sm">
            <li><Link className="hover:text-white" to="/privacy">Privacy Policy</Link></li>
            <li><Link className="hover:text-white" to="/terms">Terms and Conditions</Link></li>
          </ul>
        </div>
      </div>
      <div className="border-t border-white/10 py-4 text-center text-xs text-slate-500">© {new Date().getFullYear()} Tripora. All rights reserved.</div>
    </footer>
  );
}

export function PublicLayout() {
  return (
    <div className="flex min-h-screen flex-col">
      <Navbar />
      <main className="flex-1"><Outlet /></main>
      <Footer />
    </div>
  );
}

export function RequireUser() {
  const { user, ready } = useAuth();
  const loc = useLocation();
  if (!ready) return <Spinner />;
  if (!user) return <Navigate to="/login" replace state={{ from: loc.pathname + loc.search }} />;
  return <Outlet />;
}

export function RequireAdmin() {
  const { admin, ready } = useAuth();
  if (!ready) return <Spinner />;
  if (!admin) return <Navigate to="/admin/login" replace />;
  return <Outlet />;
}
