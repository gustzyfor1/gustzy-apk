import { useMemo, useState } from 'react';
import { Edit3, Plus, Search, Trash2 } from 'lucide-react';
import type { ClientRecord } from '../types/suite.ts';
import { formatRupiah } from '../utils/businessMath.ts';

interface ClientsPageProps {
  clients: ClientRecord[];
  symbol: string;
  onAdd: () => void;
  onEdit: (client: ClientRecord) => void;
  onDelete: (client: ClientRecord) => void;
}

export function ClientsPage({ clients, symbol, onAdd, onEdit, onDelete }: ClientsPageProps) {
  const [query, setQuery] = useState('');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return clients;
    return clients.filter((c) =>
      `${c.Company} ${c.Name} ${c.Email} ${c.Phone}`.toLowerCase().includes(q)
    );
  }, [clients, query]);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-extrabold tracking-tight text-slate-900">
            Data Klien
          </h1>
          <p className="mt-0.5 text-xs text-slate-500">
            {clients.length} klien terdaftar beserta ringkasan nilai tagihan dan sisa piutang.
          </p>
        </div>
        <button
          type="button"
          onClick={onAdd}
          className="inline-flex items-center gap-2 rounded-lg bg-[#0E1013] px-4 py-2.5 text-xs font-bold text-[#C9A02A] hover:bg-slate-800 whitespace-nowrap shrink-0"
        >
          <Plus className="h-4 w-4" />
          Tambah Klien
        </button>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-3.5">
        <div className="relative max-w-sm">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Cari perusahaan, kontak, email..."
            className="w-full rounded-lg border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-xs text-slate-900 focus:border-[#C9A02A] focus:bg-white focus:outline-none"
          />
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-10 text-center text-xs text-slate-500">
          Belum ada klien yang sesuai pencarian.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {filtered.map((c) => (
            <div
              key={c.ID}
              className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5 hover:border-[#C9A02A] transition"
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h3 className="truncate text-sm font-extrabold text-slate-900">
                      {c.Company || c.Name}
                    </h3>
                    {c.Company && c.Name && (
                      <div className="text-xs text-slate-600">u.p. {c.Name}</div>
                    )}
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => onEdit(c)}
                      className="rounded-md p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                      aria-label={`Ubah ${c.Company || c.Name}`}
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDelete(c)}
                      className="rounded-md p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                      aria-label={`Hapus ${c.Company || c.Name}`}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                <div className="mt-3 space-y-1 text-xs text-slate-500">
                  {c.Email && <div className="truncate">{c.Email}</div>}
                  {c.Phone && <div>{c.Phone}</div>}
                  {c.Address && <div className="line-clamp-2 text-[11px]">{c.Address}</div>}
                </div>
              </div>

              <div className="mt-4 grid grid-cols-3 gap-2 border-t border-slate-100 pt-3 text-[11px]">
                <div>
                  <div className="text-slate-400">Invoice</div>
                  <div className="font-bold text-slate-900 tabular-nums">{c.invoices || 0}</div>
                </div>
                <div>
                  <div className="text-slate-400">Ditagihkan</div>
                  <div className="font-bold text-slate-900 tabular-nums">
                    {formatRupiah(c.billed || 0, symbol)}
                  </div>
                </div>
                <div>
                  <div className="text-slate-400">Sisa</div>
                  <div className="font-bold text-[#9A7612] tabular-nums">
                    {formatRupiah(c.due || 0, symbol)}
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
