import { useState } from 'react';
import { ArrowRight, Pencil, Plus, Search, Trash2, X } from 'lucide-react';
import { api, formatError } from '../../lib/tauri';
import type { Snippet } from '../../lib/types';
import { ToggleSwitch } from '../components/ToggleSwitch';

interface SnippetsPageProps {
  snippets: Snippet[];
  onRefresh: () => Promise<void>;
  onError: (msg: string) => void;
}

export function SnippetsPage({ snippets, onRefresh, onError }: SnippetsPageProps) {
  const [search, setSearch] = useState('');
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
  const visible = snippets.filter(
    (s) =>
      !q ||
      s.triggerPhrase.toLowerCase().includes(q) ||
      s.expansionText.toLowerCase().includes(q),
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="font-editorial text-[32px] leading-tight font-normal">Snippets</h1>
          <p className="text-[13.5px] mt-1" style={{ color: 'var(--text-secondary)' }}>
            Speak a short trigger phrase to instantly insert links, templates, or signatures.
          </p>
        </div>

        <button
          type="button"
          onClick={openNew}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-[13px] font-medium cursor-pointer shrink-0 transition-opacity hover:opacity-90"
          style={{ backgroundColor: 'var(--btn-ink-bg)', color: 'var(--btn-ink-fg)' }}
        >
          <Plus className="w-3.5 h-3.5" /> Add new
        </button>
      </div>

      {showForm && (
        <form
          onSubmit={(e) => void handleSave(e)}
          className="rounded-2xl border p-5 space-y-4"
          style={{
            backgroundColor: 'var(--bg-cream-hero)',
            borderColor: 'var(--border-cream-hero)',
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
              className="w-full text-[13.5px] px-3.5 py-2 rounded-xl border outline-none banglish-text"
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
              className="w-full text-[13.5px] px-3.5 py-2 rounded-xl border outline-none banglish-text"
              style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-strong)' }}
            />
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <ToggleSwitch checked={exactOnly} onChange={setExactOnly} ariaLabel="Exact standalone trigger only" />
              <span className="text-[12px]" style={{ color: 'var(--text-secondary)' }}>
                Exact standalone trigger only (0ms instant match)
              </span>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setShowForm(false)}
                className="px-3.5 py-1.5 rounded-full text-[12.5px] font-medium border cursor-pointer"
                style={{ borderColor: 'var(--border-strong)' }}
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-1.5 rounded-full text-[12.5px] font-medium cursor-pointer"
                style={{ backgroundColor: 'var(--btn-ink-bg)', color: 'var(--btn-ink-fg)' }}
              >
                Save snippet
              </button>
            </div>
          </div>
        </form>
      )}

      {/* Search */}
      <div
        className="flex items-center gap-2 px-3.5 py-2 rounded-xl border"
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
          placeholder="Search snippets…"
          className="w-full text-[13.5px] bg-transparent outline-none"
        />
      </div>

      {/* Wispr-Style Horizontal Split Snippet Rows */}
      <div
        className="rounded-2xl border divide-y overflow-hidden"
        style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
      >
        {visible.length === 0 ? (
          <div className="py-12 text-center text-sm" style={{ color: 'var(--text-muted)' }}>
            No snippets yet. Create voice shortcuts for URLs, email sign-offs, or boilerplate text.
          </div>
        ) : (
          visible.map((s) => (
            <div
              key={s.id}
              className="group px-4 py-3.5 flex items-start justify-between gap-4 transition-colors hover:bg-[var(--bg-surface-hover)]"
              style={{ borderColor: 'var(--border-subtle)' }}
            >
              <div className="flex flex-col sm:flex-row sm:items-baseline gap-2 sm:gap-3 min-w-0 flex-1">
                <span
                  className="text-[13px] font-medium px-2.5 py-0.5 rounded-full shrink-0 self-start"
                  style={{
                    backgroundColor: 'var(--bg-sidebar)',
                    color: 'var(--text-primary)',
                  }}
                >
                  “{s.triggerPhrase}”
                </span>
                <ArrowRight
                  className="w-3.5 h-3.5 shrink-0 hidden sm:block self-center"
                  style={{ color: 'var(--text-muted)' }}
                />
                <p
                  className="text-[13.5px] banglish-text whitespace-pre-wrap break-words min-w-0"
                  style={{ color: 'var(--text-secondary)' }}
                >
                  {s.expansionText}
                </p>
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
