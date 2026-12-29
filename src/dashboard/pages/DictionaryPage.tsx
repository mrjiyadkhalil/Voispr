import { useState } from 'react';
import { ArrowRight, Plus, Search, Sparkles, Trash2 } from 'lucide-react';
import { api, formatError } from '../../lib/tauri';
import type { DictionaryEntry } from '../../lib/types';

interface DictionaryPageProps {
  entries: DictionaryEntry[];
  onRefresh: () => Promise<void>;
  onError: (msg: string) => void;
}

const BANGLISH_DEV_STARTER_PACK: [string | null, string][] = [
  ['ভয়েসপার', 'Voispr'],
  ['টরি', 'Tauri'],
  ['রিয়্যাক্ট', 'React'],
  ['গিটহাব', 'GitHub'],
  ['এপিআই', 'API'],
  ['ডেপ্লয়', 'deploy'],
  ['কমিট', 'commit'],
  ['ডাটাবেস', 'database'],
];

export function DictionaryPage({ entries, onRefresh, onError }: DictionaryPageProps) {
  const [spoken, setSpoken] = useState('');
  const [canonical, setCanonical] = useState('');
  const [search, setSearch] = useState('');
  const [sortBy, setSortBy] = useState<'newest' | 'oldest' | 'az'>('newest');
  const [showAdd, setShowAdd] = useState(false);
  const [loadingPack, setLoadingPack] = useState(false);

  async function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    const term = canonical.normalize('NFC').trim();
    const variant = spoken.normalize('NFC').trim();
    if (!term) return;
    try {
      await api.addDictionaryEntry(variant || null, term);
      setSpoken('');
      setCanonical('');
      setShowAdd(false);
      await onRefresh();
    } catch (err) {
      onError(formatError(err));
    }
  }

  async function handleLoadStarterPack() {
    setLoadingPack(true);
    try {
      const existing = new Set(entries.map((e) => e.canonicalTerm.toLowerCase()));
      for (const [variant, term] of BANGLISH_DEV_STARTER_PACK) {
        if (!existing.has(term.toLowerCase())) {
          await api.addDictionaryEntry(variant, term);
        }
      }
      await onRefresh();
    } catch (err) {
      onError(formatError(err));
    } finally {
      setLoadingPack(false);
    }
  }

  async function handleDelete(id: string) {
    try {
      await api.deleteDictionaryEntry(id);
      await onRefresh();
    } catch (err) {
      onError(formatError(err));
    }
  }

  const q = search.trim().toLowerCase();
  const visible = entries
    .filter(
      (e) =>
        !q ||
        e.canonicalTerm.toLowerCase().includes(q) ||
        (e.spokenVariant?.toLowerCase().includes(q) ?? false),
    )
    .sort((a, b) => {
      if (sortBy === 'az') return a.canonicalTerm.localeCompare(b.canonicalTerm);
      if (sortBy === 'oldest') return a.createdAt - b.createdAt;
      return b.createdAt - a.createdAt;
    });

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="font-editorial text-[32px] leading-tight font-normal">Dictionary</h1>
          <p className="text-[13.5px] mt-1" style={{ color: 'var(--text-secondary)' }}>
            Teach Voispr custom names, technical terms, and Banglish spelling overrides.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            disabled={loadingPack}
            onClick={() => void handleLoadStarterPack()}
            className="inline-flex items-center gap-1.5 text-[12px] font-medium px-3 py-2 rounded-full cursor-pointer disabled:opacity-50"
            style={{
              backgroundColor: 'var(--accent-lavender)',
              color: 'var(--accent-lavender-fg)',
            }}
          >
            <Sparkles className="w-3.5 h-3.5" />
            {loadingPack ? 'Loading…' : 'Banglish Dev Pack'}
          </button>

          <button
            type="button"
            onClick={() => setShowAdd((v) => !v)}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-[13px] font-medium cursor-pointer transition-opacity hover:opacity-90"
            style={{ backgroundColor: 'var(--btn-ink-bg)', color: 'var(--btn-ink-fg)' }}
          >
            <Plus className="w-3.5 h-3.5" /> Add new
          </button>
        </div>
      </div>

      {showAdd && (
        <form
          onSubmit={(e) => void handleAdd(e)}
          className="rounded-2xl border p-4 flex flex-col sm:flex-row items-center gap-2.5"
          style={{
            backgroundColor: 'var(--bg-cream-hero)',
            borderColor: 'var(--border-cream-hero)',
          }}
        >
          <input
            type="text"
            maxLength={60}
            value={spoken}
            onChange={(e) => setSpoken(e.target.value)}
            placeholder='Misheard / Bangla (optional, e.g. "ভয়েসপার")'
            className="flex-1 w-full text-[13.5px] px-3 py-2 rounded-xl border outline-none banglish-text"
            style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-strong)' }}
          />
          <ArrowRight className="w-4 h-4 shrink-0 hidden sm:block" style={{ color: 'var(--text-muted)' }} />
          <input
            type="text"
            maxLength={60}
            required
            autoFocus
            value={canonical}
            onChange={(e) => setCanonical(e.target.value)}
            placeholder='Exact spelling (e.g. "Voispr")'
            className="flex-1 w-full text-[13.5px] px-3 py-2 rounded-xl border outline-none banglish-text"
            style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-strong)' }}
          />
          <button
            type="submit"
            className="px-4 py-2 rounded-full text-[12.5px] font-medium cursor-pointer shrink-0"
            style={{ backgroundColor: 'var(--btn-ink-bg)', color: 'var(--btn-ink-fg)' }}
          >
            Save
          </button>
        </form>
      )}

      {/* Search & Sort */}
      <div className="flex gap-2.5">
        <div
          className="flex-1 flex items-center gap-2 px-3.5 py-2 rounded-xl border"
          style={{
            backgroundColor: 'var(--bg-surface-subtle)',
            borderColor: 'var(--border-subtle)',
          }}
        >
          <Search className="w-4 h-4 shrink-0" style={{ color: 'var(--text-muted)' }} />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={`Search ${entries.length} words…`}
            className="w-full text-[13.5px] bg-transparent outline-none"
          />
        </div>

        <select
          value={sortBy}
          onChange={(e) => setSortBy(e.target.value as 'newest' | 'oldest' | 'az')}
          className="text-[12px] font-medium px-3 py-2 rounded-xl border outline-none cursor-pointer"
          style={{
            backgroundColor: 'var(--bg-surface-subtle)',
            borderColor: 'var(--border-subtle)',
          }}
        >
          <option value="newest">Newest</option>
          <option value="oldest">Oldest</option>
          <option value="az">A – Z</option>
        </select>
      </div>

      {/* Clean Wispr Flow Rows */}
      <div
        className="rounded-2xl border divide-y overflow-hidden"
        style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
      >
        {visible.length === 0 ? (
          <div className="py-12 text-center text-sm" style={{ color: 'var(--text-muted)' }}>
            No dictionary words yet. Click <strong>Add new</strong> or load the Banglish Dev Pack.
          </div>
        ) : (
          visible.map((entry) => (
            <div
              key={entry.id}
              className="group px-4 py-3 flex items-center justify-between gap-3 transition-colors hover:bg-[var(--bg-surface-hover)]"
              style={{ borderColor: 'var(--border-subtle)' }}
            >
              <div className="flex flex-wrap items-center gap-2 min-w-0">
                <span className="text-[14px] font-medium banglish-text">
                  {entry.canonicalTerm}
                </span>
                {entry.spokenVariant && (
                  <span
                    className="text-[12px] px-2 py-0.5 rounded-full banglish-text"
                    style={{
                      backgroundColor: 'var(--bg-sidebar)',
                      color: 'var(--text-secondary)',
                    }}
                  >
                    from “{entry.spokenVariant}”
                  </span>
                )}
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <span
                  className="text-[11px] font-medium px-2 py-0.5 rounded-full"
                  style={{
                    backgroundColor:
                      entry.source === 'learned' ? 'var(--accent-lavender)' : 'var(--bg-sidebar)',
                    color:
                      entry.source === 'learned'
                        ? 'var(--accent-lavender-fg)'
                        : 'var(--text-muted)',
                  }}
                >
                  {entry.source === 'learned' ? '✦ Auto' : 'Manual'}
                </span>
                <button
                  type="button"
                  onClick={() => void handleDelete(entry.id)}
                  title="Remove word"
                  className="p-1.5 rounded-lg opacity-0 group-hover:opacity-100 focus:opacity-100 cursor-pointer transition-opacity hover:bg-black/5 dark:hover:bg-white/10"
                  style={{ color: 'var(--text-muted)' }}
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
