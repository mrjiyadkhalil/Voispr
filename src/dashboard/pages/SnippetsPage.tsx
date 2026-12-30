import { useState } from 'react';
import {
  ArrowRight,
  ArrowUpDown,
  Pencil,
  RefreshCw,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { api, formatError } from '../../lib/tauri';
import type { Snippet } from '../../lib/types';
import { ToggleSwitch } from '../components/ToggleSwitch';

interface SnippetsPageProps {
  snippets: Snippet[];
  onRefresh: () => Promise<void>;
  onError: (msg: string) => void;
}

type SnippetTab = 'all' | 'exact' | 'inline';

const EXAMPLE_SNIPPETS = [
  { trigger: '"my GitHub"', output: 'https://github.com/voispr/voispr' },
  { trigger: '"rewrite prompt"', output: 'Rewrite this to be more concise…' },
  { trigger: '"intro email"', output: 'Hey, would love to find some time to chat later…' },
];

export function SnippetsPage({ snippets, onRefresh, onError }: SnippetsPageProps) {
  const [tab, setTab] = useState<SnippetTab>('all');
  const [search, setSearch] = useState('');
  const [showSearch, setShowSearch] = useState(false);
  const [sortAsc, setSortAsc] = useState(false);
  const [bannerVisible, setBannerVisible] = useState(true);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [trigger, setTrigger] = useState('');
  const [expansion, setExpansion] = useState('');
  const [exactOnly, setExactOnly] = useState(false);

  function openNew() {
    setEditingId(null);
    setTrigger('');
    setExpansion('');
    setExactOnly(false);
    setShowForm(true);
  }

  function openEdit(s: Snippet) {
    setEditingId(s.id);
    setTrigger(s.triggerPhrase);
    setExpansion(s.expansionText);
    setExactOnly(s.exactOnly);
    setShowForm(true);
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    const t = trigger.normalize('NFC').trim();
    if (!t || !expansion.trim()) return;
    try {
      await api.upsertSnippet(editingId, t, expansion, exactOnly);
      setShowForm(false);
      await onRefresh();
    } catch (err) {
      onError(formatError(err));
    }
  }

  async function handleDelete(id: string) {
    try {
      await api.deleteSnippet(id);
      await onRefresh();
    } catch (err) {
      onError(formatError(err));
    }
  }

  const q = search.trim().toLowerCase();
  const visible = snippets
    .filter((s) => {
      if (tab === 'exact' && !s.exactOnly) return false;
      if (tab === 'inline' && s.exactOnly) return false;
      if (!q) return true;
      return (
        s.triggerPhrase.toLowerCase().includes(q) ||
        s.expansionText.toLowerCase().includes(q)
      );
    })
    .sort((a, b) =>
      sortAsc
        ? a.triggerPhrase.localeCompare(b.triggerPhrase)
        : b.updatedAt - a.updatedAt,
    );

  return (
    <div className="space-y-5">
      {/* Header Row */}
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-[24px] font-semibold tracking-tight">Snippets</h1>

        <button
          type="button"
          onClick={openNew}
          className="px-3.5 py-2 rounded-lg text-[12.5px] font-medium cursor-pointer transition-opacity hover:opacity-90"
          style={{ backgroundColor: 'var(--btn-ink-bg)', color: 'var(--btn-ink-fg)' }}
        >
          Add new
        </button>
      </div>

      {/* Underline Tab Bar + Utility Icons */}
      <div
        className="border-b flex items-center justify-between gap-4"
        style={{ borderColor: 'var(--border-subtle)' }}
      >
        <div className="flex items-center gap-6">
          {(
            [
              { id: 'all', label: 'All' },
              { id: 'exact', label: 'Exact match' },
              { id: 'inline', label: 'Inline' },
            ] as { id: SnippetTab; label: string }[]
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
              placeholder="Filter snippets…"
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
            title="Search snippets"
            className="p-1.5 rounded-lg cursor-pointer hover:bg-[var(--bg-surface-hover)]"
            style={{ color: 'var(--text-muted)' }}
          >
            <Search className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setSortAsc((v) => !v)}
            title="Toggle sort"
            className="p-1.5 rounded-lg cursor-pointer hover:bg-[var(--bg-surface-hover)]"
            style={{ color: sortAsc ? 'var(--text-primary)' : 'var(--text-muted)' }}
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

      {/* Add/Edit Snippet Form */}
      {showForm && (
        <form
          onSubmit={(e) => void handleSave(e)}
          className="rounded-2xl border p-5 space-y-4"
          style={{
            backgroundColor: 'var(--bg-surface-subtle)',
            borderColor: 'var(--border-subtle)',
          }}
        >
          <div className="flex items-center justify-between">
            <h2 className="text-[14px] font-semibold">
              {editingId ? 'Edit Snippet' : 'New Voice Snippet'}
            </h2>
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="p-1 rounded-lg cursor-pointer"
              style={{ color: 'var(--text-muted)' }}
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="space-y-1">
            <label className="text-[12px] font-medium" style={{ color: 'var(--text-secondary)' }}>
              When you say…
            </label>
            <input
              type="text"
              maxLength={60}
              required
              autoFocus
              value={trigger}
              onChange={(e) => setTrigger(e.target.value)}
              placeholder='e.g. "my calendar link"'
              className="w-full text-[13px] px-3.5 py-2 rounded-xl border outline-none banglish-text"
              style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-strong)' }}
            />
          </div>

          <div className="space-y-1">
            <label className="text-[12px] font-medium" style={{ color: 'var(--text-secondary)' }}>
              Voispr types…
            </label>
            <textarea
              rows={3}
              maxLength={4000}
              required
              value={expansion}
              onChange={(e) => setExpansion(e.target.value)}
              placeholder="Paste the expanded link, signature, or template…"
              className="w-full text-[13px] px-3.5 py-2 rounded-xl border outline-none banglish-text"
              style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-strong)' }}
            />
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <ToggleSwitch
                checked={exactOnly}
                onChange={setExactOnly}
                ariaLabel="Exact standalone trigger only"
              />
              <span className="text-[12px]" style={{ color: 'var(--text-secondary)' }}>
                Exact standalone trigger only (0ms instant match)
              </span>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setShowForm(false)}
                className="px-3.5 py-1.5 rounded-lg text-[12.5px] font-medium border cursor-pointer"
                style={{ borderColor: 'var(--border-strong)' }}
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-1.5 rounded-lg text-[12.5px] font-medium cursor-pointer"
                style={{ backgroundColor: 'var(--btn-ink-bg)', color: 'var(--btn-ink-fg)' }}
              >
                Save snippet
              </button>
            </div>
          </div>
        </form>
      )}

      {/* Atmospheric Editorial Banner (Wispr Flow "The stuff you shouldn't have to re-type.") */}
      {bannerVisible && (
        <section className="banner-snippets relative rounded-2xl px-6 py-6 text-white overflow-hidden space-y-4">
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
              The stuff <em className="italic">you</em> shouldn&apos;t have to re-type.
            </h2>
            <p className="text-[13px] text-white/80 max-w-xl">
              Save text you type often — an email, intro, or prompt — then say a word to drop it in
              instantly.
            </p>
          </div>

          <div className="space-y-2">
            {EXAMPLE_SNIPPETS.map((ex) => (
              <button
                key={ex.trigger}
                type="button"
                onClick={() => {
                  setEditingId(null);
                  setTrigger(ex.trigger.replace(/^"|"$/g, ''));
                  setExpansion(ex.output);
                  setExactOnly(false);
                  setShowForm(true);
                }}
                className="flex flex-wrap items-center gap-2 text-[12.5px] cursor-pointer group text-left"
              >
                <span className="px-3 py-1.5 rounded-lg bg-white/20 group-hover:bg-white/30 backdrop-blur-sm italic text-white/95 transition-colors">
                  {ex.trigger}
                </span>
                <ArrowRight className="w-3.5 h-3.5 text-white/60 shrink-0" />
                <span className="px-3 py-1.5 rounded-lg bg-white/20 group-hover:bg-white/30 backdrop-blur-sm text-white/90 truncate max-w-md transition-colors">
                  {ex.output}
                </span>
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={openNew}
            className="px-4 py-2 rounded-lg text-[12.5px] font-semibold bg-white text-[#18181A] hover:bg-white/90 cursor-pointer transition-colors"
          >
            Add new snippet
          </button>
        </section>
      )}

      {/* Clean Bordered Snippet Rows (Flow "trigger → expansion" style) */}
      <div
        className="rounded-2xl border divide-y overflow-hidden"
        style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
      >
        {visible.length === 0 ? (
          <div className="py-12 text-center text-[13.5px]" style={{ color: 'var(--text-muted)' }}>
            No snippets yet. Create voice shortcuts for URLs, email sign-offs, or prompts.
          </div>
        ) : (
          visible.map((s) => (
            <div
              key={s.id}
              className="group px-5 py-3.5 flex items-center justify-between gap-4 transition-colors hover:bg-[var(--bg-surface-hover)]"
              style={{ borderColor: 'var(--border-subtle)' }}
            >
              <div className="flex items-baseline gap-2 min-w-0 flex-1 text-[13.5px] banglish-text">
                <span className="font-medium shrink-0">{s.triggerPhrase}</span>
                <span style={{ color: 'var(--text-muted)' }}>→</span>
                <span className="truncate" style={{ color: 'var(--text-secondary)' }}>
                  {s.expansionText}
                </span>
              </div>

              <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity shrink-0">
                <button
                  type="button"
                  onClick={() => openEdit(s)}
                  title="Edit"
                  className="p-1.5 rounded-lg cursor-pointer hover:bg-black/5 dark:hover:bg-white/10"
                  style={{ color: 'var(--text-secondary)' }}
                >
                  <Pencil className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => void handleDelete(s.id)}
                  title="Delete"
                  className="p-1.5 rounded-lg cursor-pointer hover:bg-black/5 dark:hover:bg-white/10"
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
