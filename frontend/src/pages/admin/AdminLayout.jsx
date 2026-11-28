import { useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { useAuth } from '../../components/AuthContext';

const items = [
  ['/admin', 'Overview', '📊', true],
  ['/admin/packages', 'Packages', '🧳'],
  ['/admin/bookings', 'Bookings', '📖'],
  ['/admin/users', 'Users', '👥'],
  ['/admin/payments', 'Payments', '💳'],
  ['/admin/refunds', 'Refunds', '↩️'],
  ['/admin/reports', 'Reports', '📈'],
];

export default function AdminLayout() {
  const { admin, logoutAdmin } = useAuth();
  const nav = useNavigate();
  const [open, setOpen] = useState(false);
  const cls = ({ isActive }) => `flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition ${isActive ? 'bg-brand-600 text-white shadow' : 'text-slate-300 hover:bg-white/10 hover:text-white'}`;
  const menu = (
    <nav className="space-y-1" aria-label="Admin" onClick={() => setOpen(false)}>
      {items.map(([to, label, icon, end]) => <NavLink key={to} to={to} end={end} className={cls}><span aria-hidden="true">{icon}</span>{label}</NavLink>)}
    </nav>
  );
  return (
    <div className="min-h-screen bg-slate-100 lg:flex">
      <aside className="hidden w-64 shrink-0 flex-col bg-slate-900 p-5 lg:flex">
        <p className="mb-6 text-xl font-extrabold text-white">Travel<span className="text-sun-500">Mate</span> <span className="text-xs font-semibold text-slate-400">ADMIN</span></p>
        {menu}
        <div className="mt-auto border-t border-white/10 pt-4 text-xs text-slate-400">
          <p className="truncate">{admin.name}</p><p className="truncate">{admin.email}</p>
          <button className="btn-ghost btn-sm mt-3 w-full text-slate-200 hover:bg-white/10" onClick={() => { logoutAdmin(); nav('/admin/login'); }}>Logout</button>
        </div>
      </aside>
      <div className="flex-1">
        <header className="flex items-center justify-between bg-white px-4 py-3 shadow-sm lg:hidden">
          <p className="font-extrabold text-brand-800">Travel<span className="text-sun-500">Mate</span> Admin</p>
          <button className="rounded-lg p-2 hover:bg-slate-100" aria-label="Menu" aria-expanded={open} onClick={() => setOpen(!open)}>☰</button>
        </header>
        {open ? <div className="space-y-3 bg-slate-900 p-4 lg:hidden">{menu}<button className="btn-ghost btn-sm w-full text-slate-200" onClick={() => { logoutAdmin(); nav('/admin/login'); }}>Logout</button></div> : null}
        <main className="p-4 sm:p-8"><Outlet /></main>
      </div>
    </div>
  );
}
