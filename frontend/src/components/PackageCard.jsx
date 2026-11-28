import { Link } from 'react-router-dom';
import { SafeImage, Stars } from './ui';
import { money } from '../lib/format';

export default function PackageCard({ p }) {
  const soldOut = p.AvailableSeats <= 0;
  return (
    <article className="group card flex flex-col overflow-hidden transition duration-300 hover:-translate-y-1 hover:shadow-xl">
      <div className="relative h-52 overflow-hidden">
        <SafeImage src={p.Images && p.Images[0]} alt={p.Name} className="h-full w-full object-cover transition duration-500 group-hover:scale-110" />
        <span className="absolute left-3 top-3 rounded-full bg-white/90 px-3 py-1 text-xs font-semibold text-brand-700">📍 {p.Destination}</span>
        {soldOut ? <span className="absolute right-3 top-3 rounded-full bg-red-600 px-3 py-1 text-xs font-semibold text-white">Sold out</span> : null}
      </div>
      <div className="flex flex-1 flex-col p-5">
        <h3 className="text-lg font-semibold text-slate-900">{p.Name}</h3>
        <p className="mt-1 text-sm text-slate-500">🕒 {p.Duration}</p>
        <p className="mt-2 line-clamp-2 text-sm text-slate-600">{p.Description}</p>
        <div className="mt-3"><Stars value={p.Rating} count={p.ReviewCount} /></div>
        <div className="mt-4 flex items-end justify-between">
          <div>
            <p className="text-2xl font-bold text-brand-700">{money(p.Price)}</p>
            <p className="text-xs text-slate-500">per person</p>
          </div>
          <p className="text-xs text-slate-500">{soldOut ? 'No seats left' : `${p.AvailableSeats} seats left`}</p>
        </div>
        <div className="mt-4 grid grid-cols-2 gap-2">
          <Link to={`/packages/${p.PackageID}`} className="btn-outline btn-sm">View Details</Link>
          {soldOut ? <button className="btn-accent btn-sm" disabled>Book Now</button> : <Link to={`/book/${p.PackageID}`} className="btn-accent btn-sm">Book Now</Link>}
        </div>
      </div>
    </article>
  );
}
