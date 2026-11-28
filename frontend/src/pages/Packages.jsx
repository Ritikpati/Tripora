import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { api } from '../lib/api';
import PackageCard from '../components/PackageCard';
import { Alert, Empty, PageHeader, Spinner, useAsync } from '../components/ui';

export default function Packages() {
  const [params, setParams] = useSearchParams();
  const { data, error, loading } = useAsync(() => api('/packages'), []);
  const [q, setQ] = useState('');
  const [maxPrice, setMaxPrice] = useState('');
  const [sort, setSort] = useState('');
  const destination = params.get('destination') || '';
  const travellers = Number(params.get('travellers')) || 0;

  const all = data && data.packages ? data.packages : [];
  const destinations = useMemo(() => [...new Set(all.map((p) => p.Destination))].sort(), [all]);

  const list = useMemo(() => {
    let r = all.filter((p) => !destination || p.Destination.toLowerCase().includes(destination.toLowerCase()));
    if (q.trim()) r = r.filter((p) => `${p.Name} ${p.Destination} ${p.Description}`.toLowerCase().includes(q.trim().toLowerCase()));
    if (maxPrice) r = r.filter((p) => p.Price <= Number(maxPrice));
    if (travellers) r = r.filter((p) => p.AvailableSeats >= travellers);
    const s = [...r];
    if (sort === 'price_asc') s.sort((a, b) => a.Price - b.Price);
    if (sort === 'price_desc') s.sort((a, b) => b.Price - a.Price);
    if (sort === 'rating') s.sort((a, b) => b.Rating - a.Rating);
    return s;
  }, [all, destination, q, maxPrice, sort, travellers]);

  const setDest = (v) => { const n = new URLSearchParams(params); if (v) n.set('destination', v); else n.delete('destination'); setParams(n); };

  return (
    <>
      <PageHeader title="Tour Packages" subtitle="Search, filter and find the perfect trip." />
      <div id="featured" className="container-x py-10">
        <div className="card grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-4">
          <input className="input" placeholder="Search packages…" aria-label="Search packages" value={q} onChange={(e) => setQ(e.target.value)} />
          <select className="input" aria-label="Destination" value={destination} onChange={(e) => setDest(e.target.value)}>
            <option value="">All destinations</option>
            {destinations.map((d) => <option key={d} value={d}>{d}</option>)}
            {destination && !destinations.includes(destination) ? <option value={destination}>{destination}</option> : null}
          </select>
          <select className="input" aria-label="Maximum price" value={maxPrice} onChange={(e) => setMaxPrice(e.target.value)}>
            <option value="">Any price</option>
            {[10000, 15000, 20000, 40000].map((v) => <option key={v} value={v}>Up to ₹{v.toLocaleString('en-IN')}</option>)}
          </select>
          <select className="input" aria-label="Sort" value={sort} onChange={(e) => setSort(e.target.value)}>
            <option value="">Sort: Recommended</option>
            <option value="price_asc">Price: Low to High</option>
            <option value="price_desc">Price: High to Low</option>
            <option value="rating">Top Rated</option>
          </select>
        </div>
        {travellers ? <p className="mt-3 text-sm text-slate-500">Showing packages with at least {travellers} seat(s) available.</p> : null}

        <div className="mt-8">
          {loading ? <Spinner label="Loading packages…" /> : null}
          <Alert>{error}</Alert>
          {!loading && !error && list.length === 0 ? <Empty title="No packages match your search">Try clearing a filter.</Empty> : null}
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">{list.map((p) => <PackageCard key={p.PackageID} p={p} />)}</div>
        </div>
      </div>
    </>
  );
}
