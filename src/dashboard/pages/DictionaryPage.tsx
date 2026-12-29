import { useState } from 'react';
import { Plus, Search, Sparkles, Trash2 } from 'lucide-react';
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
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Dictionary</h1>
          <p className="text-sm mt-0.5" style={{ color: 'var(--text-secondary)' }}>
            Teach Voispr names, acronyms, and exact English spellings for Banglish overrides.
          </p>
        </div>

        <button
          type="button"
          disabled={loadingPack}
          onClick={() => void handleLoadStarterPack()}
          className="inline-flex items-center gap-1.5 text-xs font-medium px-3 py-2 rounded-xl border cursor-pointer shrink-0 disabled:opacity-50"
          style={{
            backgroundColor: 'var(--accent-lavender)',
            borderColor: 'transparent',
            color: 'var(--accent-lavender-fg)',
          }}
        >
          <Sparkles className="w-3.5 h-3.5" />
          {loadingPack ? 'Loading…' : 'Load Banglish Dev Pack'}
        </button>
      </div>

      {/* Quick Add Bar */}
      <form
        onSubmit={(e) => void handleAdd(e)}
        className="rounded-2xl border p-4 flex flex-col sm:flex-row gap-2.5"
        style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
      >
        <input
          type="text"
          maxLength={60}
          value={spoken}
          onChange={(e) => setSpoken(e.target.value)}
          placeholder='Spoken / misheard (optional, e.g. "ভয়েসপার")'
          className="flex-1 text-sm px-3 py-2 rounded-xl border outline-none banglish-text"
          style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-strong)' }}
        />
        <input
          type="text"
          maxLength={60}
          required
          value={canonical}
          onChange={(e) => setCanonical(e.target.value)}
          placeholder='Exact spelling (e.g. "Voispr")'
          className="flex-1 text-sm px-3 py-2 rounded-xl border outline-none banglish-text"
          style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-strong)' }}
        />
        <button
          type="submit"
          className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl text-sm font-medium text-white cursor-pointer shrink-0"
          style={{ backgroundColor: 'var(--accent-primary)' }}
        >
          <Plus className="w-4 h-4" /> Add Word
        </button>
      </form>

      {/* Search & Sort */}
      <div className="flex gap-2.5">
        <div
          className="flex-1 flex items-center gap-2 px-3 py-2 rounded-xl border"
          style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
        >
          <Search className="w-4 h-4 shrink-0" style={{ color: 'var(--text-muted)' }} />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={`Search ${entries.length} custom words…`}
            className="w-full text-sm bg-transparent outline-none"
          />
        </div>

        <select
          value={sortBy}
          onChange={(e) => setSortBy(e.target.value as 'newest' | 'oldest' | 'az')}
          className="text-xs px-3 py-2 rounded-xl border outline-none"
          style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
        >
          <option value="newest">Sort: Newest</option>
          <option value="oldest">Sort: Oldest</option>
          <option value="az">Sort: A–Z</option>
        </select>
      </div>

      {/* Entries List */}
      <div
        className="rounded-2xl border divide-y overflow-hidden"
        style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
      >
        {visible.length === 0 ? (
          <div className="p-8 text-center text-sm" style={{ color: 'var(--text-muted)' }}>
            No custom dictionary terms yet. Add a word above or load the Banglish Dev Pack.
          </div>
        ) : (
          visible.map((entry) => (
            <div
              key={entry.id}
              className="px-4 py-3 flex items-center justify-between gap-3"
              style={{ borderColor: 'var(--border-subtle)' }}
            >
              <div className="flex flex-wrap items-center gap-2 min-w-0">
                <span className="text-sm font-medium banglish-text">{entry.canonicalTerm}</span>
                {entry.spokenVariant && (
                  <span
                    className="text-xs px-2 py-0.5 rounded-md banglish-text"
                    style={{
                      backgroundColor: 'var(--bg-canvas)',
                      color: 'var(--text-secondary)',
                    }}
                  >
                    ← “{entry.spokenVariant}”
                  </span>
                )}
              </div>

              <div className="flex items-center gap-2.5 shrink-0">
                <span
                  className="text-[11px] font-mono px-2 py-0.5 rounded-md"
                  style={{
                    backgroundColor:
                      entry.source === 'learned' ? 'var(--accent-lavender)' : 'var(--bg-canvas)',
                    color:
                      entry.source === 'learned'
                        ? 'var(--accent-lavender-fg)'
                        : 'var(--text-muted)',
                  }}
                >
                  {entry.source}
                </span>
                <button
                  type="button"
                  onClick={() => void handleDelete(entry.id)}
                  title="Delete entry"
                  className="p-1.5 rounded-lg border cursor-pointer"
                  style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-muted)' }}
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
