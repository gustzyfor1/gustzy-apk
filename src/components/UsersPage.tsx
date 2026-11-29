import { Edit3, Plus, Trash2 } from 'lucide-react';
import type { UserRecord } from '../types/suite.ts';

interface UsersPageProps {
  users: UserRecord[];
  currentUserId: string;
  onAdd: () => void;
  onEdit: (user: UserRecord) => void;
  onDelete: (user: UserRecord) => void;
}

export function UsersPage({ users, currentUserId, onAdd, onEdit, onDelete }: UsersPageProps) {
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-extrabold tracking-tight text-slate-900">
            Manajemen Pengguna
          </h1>
          <p className="mt-0.5 text-xs text-slate-500">
            Kelola akun Admin dan Staff yang memiliki akses ke sistem.
          </p>
        </div>
        <button
          type="button"
          onClick={onAdd}
          className="inline-flex items-center gap-2 rounded-lg bg-[#0E1013] px-4 py-2.5 text-xs font-bold text-[#C9A02A] hover:bg-slate-800 whitespace-nowrap"
        >
          <Plus className="h-4 w-4" />
          Tambah Pengguna
        </button>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-[11px] font-bold uppercase tracking-wider text-slate-500">
              <tr>
                <th className="px-5 py-3">Username</th>
                <th className="px-4 py-3">Nama Lengkap</th>
                <th className="px-4 py-3">Peran</th>
                <th className="px-4 py-3">Login Terakhir</th>
                <th className="px-4 py-3 text-center">Status</th>
                <th className="px-5 py-3 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {users.map((u) => (
                <tr key={u.ID} className="hover:bg-slate-50">
                  <td className="px-5 py-3.5 font-mono font-bold text-slate-900">
                    @{u.Username}
                  </td>
                  <td className="px-4 py-3.5">
                    <div className="font-bold text-slate-900">{u.Name}</div>
                    {u.Email && <div className="text-[11px] text-slate-500">{u.Email}</div>}
                  </td>
                  <td className="px-4 py-3.5">
                    <span
                      className={`inline-block rounded-md px-2 py-0.5 text-[11px] font-bold ${
                        u.Role === 'Admin'
                          ? 'bg-[#0E1013] text-[#C9A02A]'
                          : 'bg-slate-100 text-slate-700'
                      }`}
                    >
                      {u.Role}
                    </span>
                  </td>
                  <td className="px-4 py-3.5 text-slate-500 font-mono text-[11px]">
                    {u.LastLogin || '-'}
                  </td>
                  <td className="px-4 py-3.5 text-center">
                    <span
                      className={`inline-block rounded-md px-2 py-0.5 text-[11px] font-semibold ${
                        u.Active
                          ? 'bg-emerald-50 text-emerald-700'
                          : 'bg-slate-100 text-slate-500'
                      }`}
                    >
                      {u.Active ? 'Aktif' : 'Nonaktif'}
                    </span>
                  </td>
                  <td className="px-5 py-3.5 text-right whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => onEdit(u)}
                      className="rounded p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                      aria-label={`Ubah ${u.Username}`}
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                    </button>
                    {u.ID !== currentUserId && (
                      <button
                        type="button"
                        onClick={() => onDelete(u)}
                        className="rounded p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                        aria-label={`Hapus ${u.Username}`}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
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
