import { useState } from 'react';
import { api } from '../../lib/api';
import { Alert, Badge, Field, Modal, SafeImage, Spinner, useAsync } from '../../components/ui';
import { money } from '../../lib/format';

const blank = { Name: '', Destination: '', Description: '', Price: '', Duration: '', AvailableSeats: 20, Status: 'Active', Hotel: '', Transport: '', Inclusions: '', Exclusions: '', Images: [], Itinerary: [{ day: 1, title: '', description: '' }] };
const lines = (s) => s.split('\n').map((x) => x.trim()).filter(Boolean);

function PackageForm({ initial, onClose, onSaved }) {
  const editing = Boolean(initial);
  const [f, setF] = useState(initial ? { ...initial, Inclusions: (initial.Inclusions || []).join('\n'), Exclusions: (initial.Exclusions || []).join('\n'), Itinerary: initial.Itinerary && initial.Itinerary.length ? initial.Itinerary : blank.Itinerary } : blank);
  const [url, setUrl] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });

  const upload = async (e) => {
    const file = e.target.files && e.target.files[0];
    e.target.value = '';
    if (!file) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) return setErr('Images must be JPG, PNG or WebP.');
    if (file.size > 3 * 1024 * 1024) return setErr('Image must be 3 MB or smaller.');
    setErr(''); setUploading(true);
    try {
      const dataBase64 = await new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result).split(',')[1]); r.onerror = () => rej(new Error('Could not read the file')); r.readAsDataURL(file); });
      const r = await api('/admin/uploads', { method: 'POST', auth: 'admin', body: { contentType: file.type, dataBase64 } });
      setF((cur) => ({ ...cur, Images: [...cur.Images, r.url] }));
    } catch (ex) { setErr(ex.message); } finally { setUploading(false); }
  };

  const addUrl = () => { if (url.trim()) { setF({ ...f, Images: [...f.Images, url.trim()] }); setUrl(''); } };
  const setDay = (i, k, v) => setF({ ...f, Itinerary: f.Itinerary.map((d, j) => (j === i ? { ...d, [k]: v } : d)) });

  const submit = async (e) => {
    e.preventDefault(); setErr(''); setBusy(true);
    const body = {
      Name: f.Name, Destination: f.Destination, Description: f.Description, Duration: f.Duration,
      Price: Number(f.Price), AvailableSeats: Number(f.AvailableSeats), Status: f.Status, Hotel: f.Hotel, Transport: f.Transport,
      Inclusions: lines(f.Inclusions), Exclusions: lines(f.Exclusions), Images: f.Images,
      Itinerary: f.Itinerary.filter((d) => d.title.trim() || d.description.trim()).map((d, i) => ({ day: i + 1, title: d.title, description: d.description })),
    };
    try {
      if (editing) await api(`/admin/packages/${encodeURIComponent(initial.PackageID)}`, { method: 'PUT', auth: 'admin', body });
      else await api('/admin/packages', { method: 'POST', auth: 'admin', body });
      onSaved();
    } catch (ex) { setErr(ex.message); } finally { setBusy(false); }
  };

  return (
    <Modal wide title={editing ? `Edit ${initial.Name}` : 'Add package'} onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Package name"><input className="input" required minLength={3} value={f.Name} onChange={set('Name')} /></Field>
          <Field label="Destination"><input className="input" required value={f.Destination} onChange={set('Destination')} /></Field>
          <Field label="Duration"><input className="input" required placeholder="3 Days / 2 Nights" value={f.Duration} onChange={set('Duration')} /></Field>
          <Field label="Price per person (₹)"><input className="input" type="number" required min="1" step="0.01" value={f.Price} onChange={set('Price')} /></Field>
          <Field label="Available seats"><input className="input" type="number" required min="0" value={f.AvailableSeats} onChange={set('AvailableSeats')} /></Field>
          <Field label="Status"><select className="input" value={f.Status} onChange={set('Status')}><option value="Active">Active (visible)</option><option value="Disabled">Disabled (hidden)</option></select></Field>
        </div>
        <Field label="Description"><textarea className="input" rows="3" required minLength={10} value={f.Description} onChange={set('Description')} /></Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Hotel details"><input className="input" value={f.Hotel} onChange={set('Hotel')} /></Field>
          <Field label="Transportation"><input className="input" value={f.Transport} onChange={set('Transport')} /></Field>
          <Field label="Inclusions" hint="One per line"><textarea className="input" rows="4" value={f.Inclusions} onChange={set('Inclusions')} /></Field>
          <Field label="Exclusions" hint="One per line"><textarea className="input" rows="4" value={f.Exclusions} onChange={set('Exclusions')} /></Field>
        </div>

        <div>
          <p className="label">Images</p>
          <div className="flex flex-wrap gap-3">
            {f.Images.map((src, i) => (
              <div key={src + i} className="relative h-20 w-28 overflow-hidden rounded-lg ring-1 ring-slate-200">
                <SafeImage src={src} alt="" className="h-full w-full object-cover" />
                <button type="button" aria-label="Remove image" onClick={() => setF({ ...f, Images: f.Images.filter((_, j) => j !== i) })} className="absolute right-1 top-1 rounded-full bg-black/60 px-1.5 text-xs text-white">✕</button>
              </div>
            ))}
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-3">
            <label className="btn-outline btn-sm cursor-pointer">{uploading ? 'Uploading…' : 'Upload image'}<input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" disabled={uploading} onChange={upload} /></label>
            <input className="input max-w-xs" placeholder="or paste an https:// image URL" value={url} onChange={(e) => setUrl(e.target.value)} />
            <button type="button" className="btn-ghost btn-sm" onClick={addUrl}>Add URL</button>
          </div>
        </div>

        <div>
          <p className="label">Itinerary</p>
          <div className="space-y-3">
            {f.Itinerary.map((d, i) => (
              <div key={i} className="grid gap-2 rounded-xl bg-slate-50 p-3 sm:grid-cols-[auto_1fr_2fr_auto] sm:items-start">
                <span className="grid h-9 w-9 place-items-center rounded-full bg-brand-600 text-sm font-bold text-white">{i + 1}</span>
                <input className="input" placeholder="Title" value={d.title} onChange={(e) => setDay(i, 'title', e.target.value)} />
                <input className="input" placeholder="What happens on this day" value={d.description} onChange={(e) => setDay(i, 'description', e.target.value)} />
                <button type="button" className="btn-ghost btn-sm text-red-600" onClick={() => setF({ ...f, Itinerary: f.Itinerary.filter((_, j) => j !== i) })}>Remove</button>
              </div>
            ))}
          </div>
          <button type="button" className="btn-outline btn-sm mt-3" onClick={() => setF({ ...f, Itinerary: [...f.Itinerary, { day: f.Itinerary.length + 1, title: '', description: '' }] })}>+ Add day</button>
        </div>

        <Alert>{err}</Alert>
        <div className="flex justify-end gap-3"><button type="button" className="btn-ghost" onClick={onClose}>Cancel</button><button className="btn-primary" disabled={busy}>{busy ? 'Saving…' : 'Save package'}</button></div>
      </form>
    </Modal>
  );
}

export default function Packages() {
  const { data, error, loading, reload } = useAsync(() => api('/admin/packages', { auth: 'admin' }), []);
  const [editing, setEditing] = useState(null); // null | 'new' | package
  const [msg, setMsg] = useState({ kind: '', text: '' });
  const act = async (fn, ok) => { setMsg({ kind: '', text: '' }); try { await fn(); setMsg({ kind: 'success', text: ok }); reload(); } catch (e) { setMsg({ kind: 'error', text: e.message }); } };
  const toggle = (p) => act(() => api(`/admin/packages/${encodeURIComponent(p.PackageID)}`, { method: 'PUT', auth: 'admin', body: { Status: p.Status === 'Active' ? 'Disabled' : 'Active' } }), `${p.Name} is now ${p.Status === 'Active' ? 'disabled' : 'active'}.`);
  const remove = (p) => { if (window.confirm(`Delete "${p.Name}"? Existing bookings keep their own copy of the package details.`)) act(() => api(`/admin/packages/${encodeURIComponent(p.PackageID)}`, { method: 'DELETE', auth: 'admin' }), `${p.Name} deleted.`); };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3"><h1 className="text-2xl font-bold">Package management</h1><button className="btn-primary" onClick={() => setEditing('new')}>+ Add package</button></div>
      <Alert kind={msg.kind || 'info'}>{msg.text}</Alert>
      {loading ? <Spinner /> : null}
      <Alert>{error}</Alert>
      {data ? (
        <div className="card overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-100">
            <thead><tr>{['Package', 'Destination', 'Price', 'Seats', 'Rating', 'Status', 'Actions'].map((h) => <th key={h} className="th">{h}</th>)}</tr></thead>
            <tbody className="divide-y divide-slate-100">
              {data.packages.map((p) => (
                <tr key={p.PackageID} className="hover:bg-slate-50">
                  <td className="td"><div className="flex items-center gap-3"><SafeImage src={p.Images[0]} alt="" className="h-10 w-14 rounded object-cover" /><div><p className="font-medium">{p.Name}</p><p className="font-mono text-xs text-slate-400">{p.PackageID}</p></div></div></td>
                  <td className="td">{p.Destination}</td><td className="td whitespace-nowrap">{money(p.Price)}</td><td className="td">{p.AvailableSeats}</td>
                  <td className="td">{p.Rating ? `${p.Rating} (${p.ReviewCount})` : '—'}</td>
                  <td className="td"><Badge tone={p.Status === 'Active' ? 'green' : 'slate'}>{p.Status}</Badge></td>
                  <td className="td"><div className="flex flex-wrap gap-2">
                    <button className="btn-outline btn-sm" onClick={() => setEditing(p)}>Edit</button>
                    <button className="btn-ghost btn-sm" onClick={() => toggle(p)}>{p.Status === 'Active' ? 'Disable' : 'Enable'}</button>
                    <button className="btn-ghost btn-sm text-red-600" onClick={() => remove(p)}>Delete</button>
                  </div></td>
                </tr>
              ))}
              {!data.packages.length ? <tr><td className="td text-slate-500" colSpan="7">No packages yet. Add one, or run the seed script from the deployment guide.</td></tr> : null}
            </tbody>
          </table>
        </div>
      ) : null}
      {editing ? <PackageForm initial={editing === 'new' ? null : editing} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); setMsg({ kind: 'success', text: 'Package saved.' }); reload(); }} /> : null}
    </div>
  );
}
