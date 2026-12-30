import { useState } from 'react';
import {
  ArrowRight,
  ArrowUpDown,
  Check,
  RefreshCw,
  Search,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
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

const QUICK_CHIPS = ['Voispr', 'Tauri', 'GitHub', 'React', 'API'];

type DictTab = 'all' | 'manual' | 'learned';

export function DictionaryPage({ entries, onRefresh, onError }: DictionaryPageProps) {
  const [tab, setTab] = useState<DictTab>('all');
  const [spoken, setSpoken] = useState('');
  const [canonical, setCanonical] = useState('');
  const [search, setSearch] = useState('');
  const [showSearch, setShowSearch] = useState(false);
  const [sortBy, setSortBy] = useState<'newest' | 'az'>('newest');
  const [showAdd, setShowAdd] = useState(false);
  const [bannerVisible, setBannerVisible] = useState(true);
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

  async function handleQuickChip(word: string) {
    if (entries.some((e) => e.canonicalTerm.toLowerCase() === word.toLowerCase())) return;
    try {
      await api.addDictionaryEntry(null, word);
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
    .filter((e) => {
      if (tab === 'manual' && e.source === 'learned') return false;
      if (tab === 'learned' && e.source !== 'learned') return false;
      if (!q) return true;
      return (
        e.canonicalTerm.toLowerCase().includes(q) ||
        (e.spokenVariant?.toLowerCase().includes(q) ?? false)
      );
    })
    .sort((a, b) =>
      sortBy === 'az'
        ? a.canonicalTerm.localeCompare(b.canonicalTerm)
        : b.createdAt - a.createdAt,
    );

  return (
    <div className="space-y-5">
      {/* Header Row */}
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-[24px] font-semibold tracking-tight">Dictionary</h1>

        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={loadingPack}
            onClick={() => void handleLoadStarterPack()}
            className="px-3.5 py-2 rounded-lg text-[12.5px] font-medium cursor-pointer transition-opacity hover:opacity-90 disabled:opacity-50"
            style={{ backgroundColor: 'var(--btn-ink-bg)', color: 'var(--btn-ink-fg)' }}
          >
            {loadingPack ? 'Importing…' : 'Starter Pack'}
          </button>
          <button
            type="button"
            onClick={() => setShowAdd((v) => !v)}
            className="px-3.5 py-2 rounded-lg text-[12.5px] font-medium cursor-pointer transition-opacity hover:opacity-90"
            style={{ backgroundColor: 'var(--btn-ink-bg)', color: 'var(--btn-ink-fg)' }}
          >
            Add new
          </button>
        </div>
      </div>

      {/* Underline Tab Bar + Right Utility Icons */}
      <div
        className="border-b flex items-center justify-between gap-4"
        style={{ borderColor: 'var(--border-subtle)' }}
      >
        <div className="flex items-center gap-6">
          {(
            [
              { id: 'all', label: 'All' },
              { id: 'manual', label: 'Personal' },
              { id: 'learned', label: 'Auto-learned' },
            ] as { id: DictTab; label: string }[]
          ).map((t) => {
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className="pb-2.5 text-[13px] font-medium border-b-2 cursor-pointer transition-colors"
                style={{
                  borderColor: active ? 'var(--text-primary)' : 'transparent',
                  color: active ? 'var(--text-primary)' : 'var(--text-secondary)',
                }}
              >
                {t.label}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-1 pb-2">
          {showSearch && (
            <input
              type="text"
              autoFocus
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter words…"
              className="w-40 text-[12.5px] px-2.5 py-1 rounded-lg border outline-none mr-1"
              style={{
                backgroundColor: 'var(--bg-surface-subtle)',
                borderColor: 'var(--border-subtle)',
              }}
            />
          )}
          <button
            type="button"
            onClick={() => {
              setShowSearch((v) => !v);
              if (showSearch) setSearch('');
            }}
            title="Search dictionary"
            className="p-1.5 rounded-lg cursor-pointer hover:bg-[var(--bg-surface-hover)]"
            style={{ color: 'var(--text-muted)' }}
          >
            <Search className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setSortBy((s) => (s === 'newest' ? 'az' : 'newest'))}
            title={`Sort: ${sortBy === 'newest' ? 'Newest' : 'A–Z'}`}
            className="p-1.5 rounded-lg cursor-pointer hover:bg-[var(--bg-surface-hover)]"
            style={{ color: sortBy === 'az' ? 'var(--text-primary)' : 'var(--text-muted)' }}
          >
            <ArrowUpDown className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => void onRefresh()}
            title="Refresh"
            className="p-1.5 rounded-lg cursor-pointer hover:bg-[var(--bg-surface-hover)]"
            style={{ color: 'var(--text-muted)' }}
          >
            <RefreshCw className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Inline Add Form */}
      {showAdd && (
        <form
          onSubmit={(e) => void handleAdd(e)}
          className="rounded-2xl border p-4 flex flex-col sm:flex-row items-center gap-2.5"
          style={{
            backgroundColor: 'var(--bg-surface-subtle)',
            borderColor: 'var(--border-subtle)',
          }}
        >
          <input
            type="text"
            maxLength={60}
            value={spoken}
            onChange={(e) => setSpoken(e.target.value)}
            placeholder='Misheard / Bangla (optional, e.g. "ভয়েসপার")'
            className="flex-1 w-full text-[13px] px-3 py-2 rounded-xl border outline-none banglish-text"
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
            className="flex-1 w-full text-[13px] px-3 py-2 rounded-xl border outline-none banglish-text"
            style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-strong)' }}
          />
          <button
            type="submit"
            className="px-4 py-2 rounded-lg text-[12.5px] font-medium cursor-pointer shrink-0"
            style={{ backgroundColor: 'var(--btn-ink-bg)', color: 'var(--btn-ink-fg)' }}
          >
            Save
          </button>
        </form>
      )}

      {/* Atmospheric Editorial Banner (Wispr Flow "Flow spells the way you do.") */}
      {bannerVisible && (
        <section className="banner-dictionary relative rounded-2xl px-6 py-6 text-white overflow-hidden space-y-4">
          <button
            type="button"
            onClick={() => setBannerVisible(false)}
            aria-label="Dismiss banner"
            className="absolute top-4 right-4 p-1 rounded-full text-white/70 hover:text-white hover:bg-white/10 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>

          <div className="space-y-1.5 pr-6">
            <h2 className="font-editorial text-[32px] leading-tight font-normal text-white">
              Voispr spells the way <em className="italic">you</em> do.
            </h2>
            <p className="text-[13px] text-white/85 max-w-xl leading-relaxed">
              Correct a spelling once or add it here manually, so your{' '}
              <strong className="font-semibold text-white">
                personal terms, tech jargon, or Banglish names
              </strong>{' '}
              are spelled right in every dictation.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setShowAdd(true)}
              className="px-4 py-2 rounded-lg text-[12.5px] font-semibold bg-white text-[#18181A] hover:bg-white/90 cursor-pointer transition-colors"
            >
              Add new word
            </button>
            {QUICK_CHIPS.map((chip) => {
              const added = entries.some(
                (e) => e.canonicalTerm.toLowerCase() === chip.toLowerCase(),
              );
              return (
                <button
                  key={chip}
                  type="button"
                  disabled={added}
                  onClick={() => void handleQuickChip(chip)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-[12.5px] font-medium bg-white/25 hover:bg-white/35 disabled:bg-white/15 disabled:opacity-75 text-white backdrop-blur-sm cursor-pointer disabled:cursor-default transition-colors"
                >
                  {added && <Check className="w-3.5 h-3.5" />}
                  {chip}
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* Clean Bordered Word List */}
      <div
        className="rounded-2xl border divide-y overflow-hidden"
        style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
      >
        {visible.length === 0 ? (
          <div className="py-12 text-center text-[13.5px]" style={{ color: 'var(--text-muted)' }}>
            No dictionary words yet. Click <strong>Add new</strong> or pick a word above.
          </div>
        ) : (
          visible.map((entry) => (
            <div
              key={entry.id}
              className="group px-5 py-3.5 flex items-center justify-between gap-3 transition-colors hover:bg-[var(--bg-surface-hover)]"
              style={{ borderColor: 'var(--border-subtle)' }}
            >
              <div className="flex flex-wrap items-center gap-2 min-w-0">
                <span className="text-[13.5px] font-normal banglish-text">
                  {entry.canonicalTerm}
                </span>
                {entry.source === 'learned' && (
                  <Sparkles className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                )}
                {entry.spokenVariant && (
                  <span
                    className="text-[12px] px-2 py-0.5 rounded-md banglish-text"
                    style={{
                      backgroundColor: 'var(--bg-surface-subtle)',
                      color: 'var(--text-muted)',
                    }}
                  >
                    ← {entry.spokenVariant}
                  </span>
                )}
              </div>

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
          ))
        )}
      </div>
    </div>
  );
}
