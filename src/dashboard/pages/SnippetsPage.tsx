import { useState } from 'react';
import { Mic, Pencil, Plus, Search, Trash2, X } from 'lucide-react';
import { api, formatError } from '../../lib/tauri';
import type { Snippet } from '../../lib/types';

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
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Snippets</h1>
          <p className="text-sm mt-0.5" style={{ color: 'var(--text-secondary)' }}>
            Say a short trigger phrase to instantly insert templates, links, or Bangla sign-offs.
          </p>
        </div>

        <button
          type="button"
          onClick={openNew}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-sm font-medium text-white cursor-pointer shrink-0"
          style={{ backgroundColor: 'var(--accent-primary)' }}
        >
          <Plus className="w-4 h-4" /> New Snippet
        </button>
      </div>

      {showForm && (
        <form
          onSubmit={(e) => void handleSave(e)}
          className="rounded-2xl border p-5 space-y-3.5"
          style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--accent-primary)' }}
        >
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold">
              {editingId ? 'Edit Voice Snippet' : 'Create Voice Snippet'}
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
            <label className="text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
              Spoken Trigger Phrase (max 60 chars)
            </label>
            <input
              type="text"
              maxLength={60}
              required
              value={trigger}
              onChange={(e) => setTrigger(e.target.value)}
              placeholder='e.g. "my github repo" or "meeting link"'
              className="w-full text-sm px-3 py-2 rounded-xl border outline-none banglish-text"
              style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-strong)' }}
            />
          </div>

          <div className="space-y-1">
            <label className="text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
              Expanded Text (max 4,000 chars)
            </label>
            <textarea
              rows={4}
              maxLength={4000}
              required
              value={expansion}
              onChange={(e) => setExpansion(e.target.value)}
              placeholder="Paste the full template, URL, signature, or code block…"
              className="w-full text-sm px-3 py-2 rounded-xl border outline-none banglish-text"
              style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-strong)' }}
            />
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <label className="inline-flex items-center gap-2 text-xs cursor-pointer">
              <input
                type="checkbox"
                checked={exactOnly}
                onChange={(e) => setExactOnly(e.target.checked)}
              />
              <span>Exact standalone trigger only (instant 0ms fast-path)</span>
            </label>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setShowForm(false)}
                className="px-3.5 py-1.5 rounded-xl text-xs font-medium border cursor-pointer"
                style={{ borderColor: 'var(--border-strong)' }}
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-1.5 rounded-xl text-xs font-medium text-white cursor-pointer"
                style={{ backgroundColor: 'var(--accent-primary)' }}
              >
                Save Snippet
              </button>
            </div>
          </div>
        </form>
      )}

      {/* Search */}
      <div
        className="flex items-center gap-2 px-3 py-2 rounded-xl border"
        style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
      >
        <Search className="w-4 h-4 shrink-0" style={{ color: 'var(--text-muted)' }} />
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search voice snippets…"
          className="w-full text-sm bg-transparent outline-none"
        />
      </div>

      {/* Snippets List */}
      <div
        className="rounded-2xl border divide-y overflow-hidden"
        style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
      >
        {visible.length === 0 ? (
          <div className="p-8 text-center text-sm" style={{ color: 'var(--text-muted)' }}>
            No snippets yet. Create a voice shortcut to insert frequently used links or templates.
          </div>
        ) : (
          visible.map((s) => (
            <div
              key={s.id}
              className="p-4 flex items-start justify-between gap-4"
              style={{ borderColor: 'var(--border-subtle)' }}
            >
              <div className="space-y-1.5 min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span
                    className="inline-flex items-center gap-1.5 text-xs font-medium px-2.5 py-0.5 rounded-full"
                    style={{
                      backgroundColor: 'var(--accent-soft)',
                      color: 'var(--accent-primary)',
                    }}
                  >
                    <Mic className="w-3 h-3" /> “{s.triggerPhrase}”
                  </span>
                  {s.exactOnly && (
                    <span
                      className="text-[11px] font-mono px-1.5 py-0.5 rounded"
                      style={{ backgroundColor: 'var(--bg-canvas)', color: 'var(--text-muted)' }}
                    >
                      exact-only
                    </span>
                  )}
                </div>
                <p
                  className="text-sm banglish-text whitespace-pre-wrap break-words"
                  style={{ color: 'var(--text-secondary)' }}
                >
                  {s.expansionText}
                </p>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => openEdit(s)}
                  title="Edit snippet"
                  className="p-1.5 rounded-lg border cursor-pointer"
                  style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
                >
                  <Pencil className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => void handleDelete(s.id)}
                  title="Delete snippet"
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
