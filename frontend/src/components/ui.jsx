import { useEffect, useRef, useState } from 'react';
import { FALLBACK_IMG } from '../data/content';
import { imageUrl } from '../lib/config';
import { bookingTone } from '../lib/format';

export function Spinner({ label = 'Loading…' }) {
  return (
    <div className="flex items-center justify-center gap-3 py-16 text-slate-500" role="status">
      <span className="h-6 w-6 animate-spin rounded-full border-2 border-brand-200 border-t-brand-600" />
      <span className="text-sm">{label}</span>
    </div>
  );
}

const alertStyles = {
  error: 'bg-red-50 text-red-700 ring-red-200',
  success: 'bg-green-50 text-green-700 ring-green-200',
  info: 'bg-sky-50 text-sky-800 ring-sky-200',
  warn: 'bg-amber-50 text-amber-800 ring-amber-200',
};
export function Alert({ kind = 'error', children, className = '' }) {
  if (!children) return null;
  return <div role="alert" className={`rounded-xl px-4 py-3 text-sm ring-1 ${alertStyles[kind]} ${className}`}>{children}</div>;
}

export function SafeImage({ src, alt, className = '' }) {
  const [broken, setBroken] = useState(false);
  const url = imageUrl(src);
  useEffect(() => setBroken(false), [src]);
  return <img src={broken || !url ? FALLBACK_IMG : url} alt={alt} loading="lazy" onError={() => setBroken(true)} className={className} />;
}

export function Stars({ value = 0, count }) {
  const full = Math.round(value);
  return (
    <span className="inline-flex items-center gap-1 text-sm" aria-label={`Rated ${value} out of 5`}>
      <span className="text-amber-400">{'★'.repeat(full)}<span className="text-slate-300">{'★'.repeat(5 - full)}</span></span>
      <span className="font-medium text-slate-700">{value ? value.toFixed(1) : 'New'}</span>
      {count ? <span className="text-slate-400">({count})</span> : null}
    </span>
  );
}

const tones = {
  green: 'bg-green-100 text-green-700', red: 'bg-red-100 text-red-700', amber: 'bg-amber-100 text-amber-800',
  blue: 'bg-sky-100 text-sky-700', slate: 'bg-slate-100 text-slate-600',
};
export function Badge({ tone = 'slate', children }) {
  return <span className={`inline-block whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold ${tones[tone]}`}>{children}</span>;
}
export const StatusBadge = ({ status }) => <Badge tone={bookingTone[status] || 'slate'}>{status}</Badge>;

export function PaymentBadge({ status }) {
  const tone = { Paid: 'green', SUCCESS: 'green', Pending: 'amber', INITIATED: 'amber', FAILED: 'red', 'Not Paid': 'slate' }[status] || 'slate';
  return <Badge tone={tone}>{status === 'SUCCESS' ? 'Paid' : status === 'INITIATED' ? 'Initiated' : status === 'FAILED' ? 'Failed' : status}</Badge>;
}

export function Modal({ title, onClose, children, wide = false }) {
  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-slate-900/50 p-4 animate-fadeIn" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div role="dialog" aria-modal="true" aria-label={title} className={`my-8 w-full ${wide ? 'max-w-3xl' : 'max-w-lg'} rounded-2xl bg-white p-6 shadow-2xl`}>
        <div className="mb-4 flex items-start justify-between gap-4">
          <h3 className="text-lg font-semibold text-slate-900">{title}</h3>
          <button onClick={onClose} className="rounded-full p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700" aria-label="Close">✕</button>
        </div>
        {children}
      </div>
    </div>
  );
}

export function Field({ label, hint, children }) {
  return (
    <label className="block">
      <span className="label">{label}</span>
      {children}
      {hint ? <span className="mt-1 block text-xs text-slate-500">{hint}</span> : null}
    </label>
  );
}

export function Reveal({ children, className = '', delay = 0 }) {
  const ref = useRef(null);
  const [show, setShow] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === 'undefined') { setShow(true); return undefined; }
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setShow(true); io.disconnect(); } }, { threshold: 0.12 });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return <div ref={ref} style={{ transitionDelay: `${delay}ms` }} className={`reveal ${show ? 'show' : ''} ${className}`}>{children}</div>;
}

export function PageHeader({ title, subtitle }) {
  return (
    <div className="bg-gradient-to-r from-brand-700 to-brand-500 py-14 text-white">
      <div className="container-x">
        <h1 className="text-3xl font-bold sm:text-4xl animate-fadeUp">{title}</h1>
        {subtitle ? <p className="mt-2 max-w-2xl text-brand-50 animate-fadeUp">{subtitle}</p> : null}
      </div>
    </div>
  );
}

export function Empty({ title, children }) {
  return (
    <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center">
      <p className="font-semibold text-slate-700">{title}</p>
      {children ? <p className="mt-1 text-sm text-slate-500">{children}</p> : null}
    </div>
  );
}

export function StatCard({ label, value, tone = 'brand', hint }) {
  const ring = { brand: 'text-brand-700', green: 'text-green-600', red: 'text-red-600', amber: 'text-amber-600', blue: 'text-sky-600' }[tone];
  return (
    <div className="card p-5 transition hover:-translate-y-0.5 hover:shadow-md">
      <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{label}</p>
      <p className={`mt-2 text-2xl font-bold sm:text-3xl ${ring}`}>{value}</p>
      {hint ? <p className="mt-1 text-xs text-slate-400">{hint}</p> : null}
    </div>
  );
}

// useAsync: loads data and exposes {data, error, loading, reload}
export function useAsync(fn, deps = []) {
  const [state, setState] = useState({ data: null, error: '', loading: true });
  const [tick, setTick] = useState(0);
  useEffect(() => {
    let alive = true;
    setState((s) => ({ ...s, loading: true, error: '' }));
    fn().then(
      (data) => alive && setState({ data, error: '', loading: false }),
      (e) => alive && setState({ data: null, error: e.message || 'Something went wrong', loading: false }),
    );
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, tick]);
  return { ...state, reload: () => setTick((t) => t + 1) };
}
