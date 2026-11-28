import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api } from '../lib/api';
import { todayStr } from '../lib/format';
import { DESTINATIONS, HERO_IMAGE, TESTIMONIALS, WHY_US } from '../data/content';
import PackageCard from '../components/PackageCard';
import { Alert, Reveal, SafeImage, Spinner, Stars, useAsync } from '../components/ui';

function SearchBox() {
  const nav = useNavigate();
  const [f, setF] = useState({ destination: '', date: '', travellers: 2 });
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const submit = (e) => {
    e.preventDefault();
    const q = new URLSearchParams();
    if (f.destination.trim()) q.set('destination', f.destination.trim());
    if (f.date) q.set('date', f.date);
    q.set('travellers', String(Math.max(1, Number(f.travellers) || 1)));
    nav(`/packages?${q.toString()}`);
  };
  return (
    <form onSubmit={submit} className="mx-auto mt-10 grid max-w-4xl gap-3 rounded-2xl bg-white p-4 shadow-2xl sm:grid-cols-2 lg:grid-cols-[1.4fr_1fr_1fr_auto] animate-fadeUp" aria-label="Search packages">
      <label className="block"><span className="label">Destination</span>
        <input className="input" list="dest-list" placeholder="Where to?" value={f.destination} onChange={set('destination')} />
        <datalist id="dest-list">{DESTINATIONS.map((d) => <option key={d.name} value={d.name} />)}</datalist>
      </label>
      <label className="block"><span className="label">Travel Date</span>
        <input className="input" type="date" min={todayStr(1)} value={f.date} onChange={set('date')} />
      </label>
      <label className="block"><span className="label">Number of Travellers</span>
        <input className="input" type="number" min="1" max="20" value={f.travellers} onChange={set('travellers')} />
      </label>
      <button className="btn-accent self-end py-3" type="submit">Search</button>
    </form>
  );
}

export default function Home() {
  const { data, error, loading } = useAsync(() => api('/packages', { query: { sort: 'rating' } }), []);
  const featured = (data && data.packages ? data.packages : []).slice(0, 6);
  return (
    <>
      <section className="relative isolate overflow-hidden bg-brand-900 text-white">
        <SafeImage src={HERO_IMAGE} alt="" className="absolute inset-0 -z-10 h-full w-full object-cover opacity-60" />
        <div className="absolute inset-0 -z-10 bg-gradient-to-b from-brand-900/70 via-brand-900/40 to-slate-900/80" />
        <div className="container-x py-24 text-center sm:py-32">
          <h1 className="text-4xl font-extrabold leading-tight sm:text-6xl animate-fadeUp">Explore the World. Create Memories.</h1>
          <p className="mx-auto mt-5 max-w-2xl text-lg text-brand-50 animate-fadeUp">Discover amazing destinations, book unforgettable adventures and travel with confidence.</p>
          <div className="mt-8 flex flex-wrap justify-center gap-3 animate-fadeUp">
            <Link to="/packages" className="btn-accent px-7 py-3">Explore Packages</Link>
            <Link to="/packages#featured" className="btn bg-white px-7 py-3 text-brand-700 hover:bg-brand-50">Book Your Trip</Link>
          </div>
          <SearchBox />
        </div>
      </section>

      <section className="container-x py-16">
        <Reveal><h2 className="text-center text-3xl font-bold text-slate-900">Popular Destinations</h2>
          <p className="mx-auto mt-2 max-w-xl text-center text-slate-500">Hand-picked places travellers love most.</p></Reveal>
        <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {DESTINATIONS.map((d, i) => (
            <Reveal key={d.name} delay={i * 60}>
              <Link to={`/packages?destination=${encodeURIComponent(d.name)}`} className="group relative block h-64 overflow-hidden rounded-2xl shadow-sm">
                <SafeImage src={d.image} alt={d.name} className="h-full w-full object-cover transition duration-500 group-hover:scale-110" />
                <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/10 to-transparent" />
                <div className="absolute bottom-4 left-4 text-white"><p className="text-xl font-bold">{d.name}</p><p className="text-sm text-white/80">{d.tagline}</p></div>
              </Link>
            </Reveal>
          ))}
        </div>
      </section>

      <section className="bg-white py-16">
        <div className="container-x">
          <Reveal><h2 className="text-center text-3xl font-bold text-slate-900">Featured Tour Packages</h2>
            <p className="mx-auto mt-2 max-w-xl text-center text-slate-500">Top-rated trips with everything planned for you.</p></Reveal>
          <div className="mt-10">
            {loading ? <Spinner label="Loading packages…" /> : null}
            <Alert>{error}</Alert>
            {!loading && !error && featured.length === 0 ? <p className="text-center text-slate-500">Packages will appear here once they are added.</p> : null}
            <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">{featured.map((p) => <PackageCard key={p.PackageID} p={p} />)}</div>
            <div className="mt-8 text-center"><Link to="/packages" className="btn-outline">View all packages</Link></div>
          </div>
        </div>
      </section>

      <section className="container-x py-16">
        <Reveal><h2 className="text-center text-3xl font-bold text-slate-900">Why Choose Us</h2></Reveal>
        <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-5">
          {WHY_US.map((w, i) => (
            <Reveal key={w.title} delay={i * 70}>
              <div className="card h-full p-6 text-center transition hover:-translate-y-1 hover:shadow-lg">
                <div className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-brand-50 text-2xl">{w.icon}</div>
                <h3 className="mt-4 font-semibold text-slate-900">{w.title}</h3>
                <p className="mt-2 text-sm text-slate-500">{w.text}</p>
              </div>
            </Reveal>
          ))}
        </div>
      </section>

      <section className="bg-brand-50 py-16">
        <div className="container-x">
          <Reveal><h2 className="text-center text-3xl font-bold text-slate-900">What Travellers Say</h2></Reveal>
          <div className="mt-10 grid gap-6 md:grid-cols-3">
            {TESTIMONIALS.map((t, i) => (
              <Reveal key={t.name} delay={i * 80}>
                <figure className="card h-full p-6">
                  <Stars value={t.rating} />
                  <blockquote className="mt-3 text-slate-600">“{t.text}”</blockquote>
                  <figcaption className="mt-4 text-sm"><span className="font-semibold text-slate-900">{t.name}</span><span className="text-slate-400"> · {t.place}</span></figcaption>
                </figure>
              </Reveal>
            ))}
          </div>
        </div>
      </section>
    </>
  );
}
