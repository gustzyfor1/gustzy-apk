import { useMemo, useState } from 'react';
import { Edit3, Plus, Search, Trash2 } from 'lucide-react';
import type { ServiceRecord } from '../types/suite.ts';
import { formatRupiah } from '../utils/businessMath.ts';

interface ServicesPageProps {
  services: ServiceRecord[];
  symbol: string;
  onAdd: () => void;
  onEdit: (service: ServiceRecord) => void;
  onDelete: (service: ServiceRecord) => void;
}

export function ServicesPage({ services, symbol, onAdd, onEdit, onDelete }: ServicesPageProps) {
  const [query, setQuery] = useState('');
  const [catFilter, setCatFilter] = useState('');

  const categories = useMemo(
    () => Array.from(new Set(services.map((s) => s.Category).filter(Boolean))),
    [services]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return services.filter((s) => {
      if (catFilter && s.Category !== catFilter) return false;
      if (q && !`${s.Category} ${s.Name} ${s.Description}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [services, query, catFilter]);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-extrabold tracking-tight text-slate-900">
            Katalog Layanan
          </h1>
          <p className="mt-0.5 text-xs text-slate-500">
            {services.length} paket layanan standar siap disisipkan langsung ke Invoice &amp; Penawaran.
          </p>
        </div>
        <button
          type="button"
          onClick={onAdd}
          className="inline-flex items-center gap-2 rounded-lg bg-[#0E1013] px-4 py-2.5 text-xs font-bold text-[#C9A02A] hover:bg-slate-800 whitespace-nowrap shrink-0"
        >
          <Plus className="h-4 w-4" />
          Tambah Layanan
        </button>
      </div>

      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-3.5">
        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => setCatFilter('')}
            className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${
              catFilter === '' ? 'bg-[#0E1013] text-[#C9A02A]' : 'bg-slate-100 text-slate-600'
            }`}
          >
            Semua
          </button>
          {categories.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCatFilter(cat)}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${
                catFilter === cat ? 'bg-[#0E1013] text-[#C9A02A]' : 'bg-slate-100 text-slate-600'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        <div className="relative w-full md:w-72">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Cari layanan..."
            className="w-full rounded-lg border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-xs text-slate-900 focus:border-[#C9A02A] focus:bg-white focus:outline-none"
          />
        </div>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-[11px] font-bold uppercase tracking-wider text-slate-500">
              <tr>
                <th className="px-5 py-3">Kategori</th>
                <th className="px-4 py-3">Layanan &amp; Deskripsi</th>
                <th className="px-4 py-3 text-right">Harga</th>
                <th className="px-4 py-3 text-center">Status</th>
                <th className="px-5 py-3 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.map((s) => (
                <tr key={s.ID} className="hover:bg-slate-50">
                  <td className="px-5 py-3.5 font-semibold text-slate-700 whitespace-nowrap">
                    {s.Category}
                  </td>
                  <td className="px-4 py-3.5">
                    <div className="font-bold text-slate-900">{s.Name}</div>
                    {s.Description && (
                      <div className="mt-0.5 text-[11px] text-slate-500 max-w-xl">
                        {s.Description}
                      </div>
                    )}
                  </td>
                  <td className="px-4 py-3.5 text-right font-bold text-slate-900 tabular-nums whitespace-nowrap">
                    {formatRupiah(s.Price, symbol)} / {s.Unit}
                  </td>
                  <td className="px-4 py-3.5 text-center">
                    <span
                      className={`inline-block rounded-md px-2 py-0.5 text-[11px] font-semibold ${
                        s.Active
                          ? 'bg-emerald-50 text-emerald-700'
                          : 'bg-slate-100 text-slate-500'
                      }`}
                    >
                      {s.Active ? 'Aktif' : 'Nonaktif'}
                    </span>
                  </td>
                  <td className="px-5 py-3.5 text-right whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => onEdit(s)}
                      className="rounded p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                      aria-label={`Ubah ${s.Name}`}
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDelete(s)}
                      className="rounded p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                      aria-label={`Hapus ${s.Name}`}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
