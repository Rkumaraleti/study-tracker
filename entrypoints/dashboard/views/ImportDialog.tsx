import { useState } from 'react';
import { importLessons, type ImportRow } from '@/lib/files';
import { fmtMin } from '@/lib/dates';

export default function ImportDialog({ rows, onClose }: { rows: ImportRow[]; onClose: () => void }) {
  const [busy, setBusy] = useState(false);
  const valid = rows.filter((r) => r.lesson).length;

  const confirm = async () => {
    setBusy(true);
    await importLessons(rows);
    onClose();
  };

  return (
    <div className="no-print fixed inset-0 z-50 flex items-center justify-center bg-ink/20 p-6">
      <div className="flex max-h-full w-full max-w-3xl flex-col rounded-xl border border-line bg-card">
        <div className="border-b border-line px-5 py-4">
          <h3 className="text-sm font-semibold">Import preview</h3>
          <p className="mt-1 text-xs text-muted">
            <span className="num">{valid}</span> of <span className="num">{rows.length}</span> rows will be added. Blank
            date or subject inherits from the row above; a blank URL becomes an offline lesson.
          </p>
        </div>
        <div className="overflow-auto">
          <table className="w-full text-left text-sm">
            <thead className="sticky top-0 bg-card text-xs text-muted">
              <tr>
                {['Row', 'Date', 'Subject', 'Lesson', 'Min', 'Mode', 'Notes'].map((h) => (
                  <th key={h} className="border-b border-line px-3 py-2 font-medium">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.row} className={r.lesson ? '' : 'text-muted line-through'}>
                  <td className="num border-b border-line px-3 py-1.5">{r.row}</td>
                  <td className="num border-b border-line px-3 py-1.5">{r.lesson?.date ?? ''}</td>
                  <td className="border-b border-line px-3 py-1.5">{r.lesson?.subject ?? ''}</td>
                  <td className="border-b border-line px-3 py-1.5">{r.lesson?.title ?? ''}</td>
                  <td className="num border-b border-line px-3 py-1.5">{r.lesson ? fmtMin(r.lesson.plannedMin) : ''}</td>
                  <td className="border-b border-line px-3 py-1.5">{r.lesson ? (r.lesson.mode === 'url' ? 'Online' : 'Offline') : ''}</td>
                  <td className="border-b border-line px-3 py-1.5 text-xs text-muted no-underline">{r.warnings.join('; ')}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="flex justify-end gap-2 border-t border-line px-5 py-3">
          <button onClick={onClose} className="rounded-lg border border-line px-3.5 py-1.5 text-sm">
            Cancel
          </button>
          <button
            onClick={confirm}
            disabled={busy || valid === 0}
            className="rounded-lg bg-accent px-3.5 py-1.5 text-sm font-medium text-white"
          >
            Import {valid} lessons
          </button>
        </div>
      </div>
    </div>
  );
}
