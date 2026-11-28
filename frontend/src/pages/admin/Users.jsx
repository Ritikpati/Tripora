import { useState } from 'react';
import { api } from '../../lib/api';
import { Alert, Modal, PaymentBadge, Spinner, StatusBadge, useAsync } from '../../components/ui';
import { fmtDate, money } from '../../lib/format';

function History({ user, onClose }) {
  const { data, error, loading } = useAsync(() => api(`/admin/users/${encodeURIComponent(user.UserID)}/bookings`, { auth: 'admin' }), [user.UserID]);
  return (
    <Modal wide title={`Bookings – ${user.Name}`} onClose={onClose}>
      {loading ? <Spinner /> : null}<Alert>{error}</Alert>
      {data ? (
        data.bookings.length ? (
          <div className="overflow-x-auto"><table className="min-w-full divide-y divide-slate-100">
            <thead><tr>{['Booking', 'Package', 'Travel', 'Amount', 'Payment', 'Status'].map((h) => <th key={h} className="th">{h}</th>)}</tr></thead>
            <tbody className="divide-y divide-slate-100">{data.bookings.map((b) => (
              <tr key={b.BookingID}><td className="td font-mono text-xs">{b.BookingID}</td><td className="td">{b.PackageName}</td><td className="td whitespace-nowrap">{fmtDate(b.TravelDate)}</td><td className="td">{money(b.TotalAmount)}</td><td className="td"><PaymentBadge status={b.PaymentStatus} /></td><td className="td"><StatusBadge status={b.BookingStatus} /></td></tr>
            ))}</tbody></table></div>
        ) : <p className="text-sm text-slate-500">This user has no bookings yet.</p>
      ) : null}
    </Modal>
  );
}

export default function Users() {
  const [search, setSearch] = useState('');
  const [applied, setApplied] = useState('');
  const { data, error, loading } = useAsync(() => api('/admin/users', { auth: 'admin', query: { search: applied } }), [applied]);
  const [sel, setSel] = useState(null);
  return (
    <div className="space-y-5">
      <h1 className="text-2xl font-bold">User management</h1>
      <form className="card flex gap-3 p-4" onSubmit={(e) => { e.preventDefault(); setApplied(search.trim()); }}>
        <input className="input" placeholder="Search by name, email or phone" aria-label="Search users" value={search} onChange={(e) => setSearch(e.target.value)} />
        <button className="btn-primary btn-sm">Search</button>
      </form>
      {loading ? <Spinner /> : null}<Alert>{error}</Alert>
      {data ? (
        <div className="card overflow-x-auto"><table className="min-w-full divide-y divide-slate-100">
          <thead><tr>{['Name', 'Email', 'Phone', 'Joined', 'Actions'].map((h) => <th key={h} className="th">{h}</th>)}</tr></thead>
          <tbody className="divide-y divide-slate-100">
            {data.users.map((u) => (
              <tr key={u.UserID} className="hover:bg-slate-50"><td className="td font-medium">{u.Name}</td><td className="td">{u.Email}</td><td className="td">{u.Phone}</td><td className="td whitespace-nowrap">{fmtDate(u.CreatedAt)}</td>
                <td className="td"><button className="btn-outline btn-sm" onClick={() => setSel(u)}>Booking history</button></td></tr>
            ))}
            {!data.users.length ? <tr><td className="td text-slate-500" colSpan="5">No users found.</td></tr> : null}
          </tbody></table></div>
      ) : null}
      {sel ? <History user={sel} onClose={() => setSel(null)} /> : null}
    </div>
  );
}
