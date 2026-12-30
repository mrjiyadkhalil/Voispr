import { useEffect, useState } from 'react';
import { Check, ClipboardPaste, Copy, Mic, Plus, Search, Square, Trash2, X } from 'lucide-react';
import { isTauriRuntime, onHistoryUpdated } from '../../lib/tauri';
import type { AppSettings, DictationStatePayload, TranscriptRecord } from '../../lib/types';

interface ScratchpadNote {
  id: string;
  title: string;
  body: string;
  updatedAt: number;
}

interface ScratchpadPageProps {
  settings: AppSettings;
  dictState: DictationStatePayload;
  latestTranscript?: TranscriptRecord | null;
  onToggleDictation: () => Promise<void>;
}

const STORAGE_KEY = 'voispr_scratchpad_notes_v1';

function loadNotes(): ScratchpadNote[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function ScratchpadPage({
  settings,
  dictState,
  latestTranscript,
  onToggleDictation,
}: ScratchpadPageProps) {
  const [notes, setNotes] = useState<ScratchpadNote[]>(loadNotes);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [showSearch, setShowSearch] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(notes));
    } catch {
      // Ignore storage quota errors
    }
  }, [notes]);

  // Append newly dictated text to the active note when auto-paste is off or in browser preview
  useEffect(() => {
    if (!activeId) return;
    if (isTauriRuntime() && settings.autoPaste) return;
    const unsub = onHistoryUpdated((rec) => {
      if (!rec.cleanedText) return;
      setNotes((prev) =>
        prev.map((n) =>
          n.id === activeId
            ? {
                ...n,
                body: n.body ? `${n.body}\n${rec.cleanedText}` : rec.cleanedText!,
                updatedAt: Date.now(),
              }
            : n,
        ),
      );
    });
    return () => {
      void unsub.then((fn) => fn());
    };
  }, [activeId, settings.autoPaste]);

  const activeNote = notes.find((n) => n.id === activeId) ?? null;
  const isListening = dictState.phase === 'listening';

  function createNote() {
    const id = `note_${Date.now()}`;
    const fresh: ScratchpadNote = {
      id,
      title: 'Untitled',
      body: '',
      updatedAt: Date.now(),
    };
    setNotes((prev) => [fresh, ...prev]);
    setActiveId(id);
  }

  function updateActive(patch: Partial<Pick<ScratchpadNote, 'title' | 'body'>>) {
    if (!activeId) return;
    setNotes((prev) =>
      prev.map((n) => (n.id === activeId ? { ...n, ...patch, updatedAt: Date.now() } : n)),
    );
  }

  function deleteNote(id: string) {
    setNotes((prev) => prev.filter((n) => n.id !== id));
    if (activeId === id) setActiveId(null);
  }

  async function handleCopy(id: string, text: string) {
    await navigator.clipboard.writeText(text);
    setCopiedId(id);
    window.setTimeout(() => setCopiedId((c) => (c === id ? null : c)), 1400);
  }

  const q = search.trim().toLowerCase();
  const visible = notes.filter(
    (n) =>
      !q ||
      n.title.toLowerCase().includes(q) ||
      n.body.toLowerCase().includes(q),
  );

  return (
    <div className="space-y-5">
      {/* Header Row */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <h1 className="text-[24px] font-semibold tracking-tight">Scratchpad</h1>
          <span
            className="text-[11px] font-semibold px-2 py-0.5 rounded-md"
            style={{ backgroundColor: 'var(--btn-ink-bg)', color: 'var(--btn-ink-fg)' }}
          >
            Beta
          </span>
        </div>

        <div className="flex items-center gap-2.5">
          <span className="text-[12px]" style={{ color: 'var(--text-muted)' }}>
            Hold{' '}
            <span className="kbd-cap mx-0.5">
              {settings.enableModifierPttHook ? 'Ctrl + Win' : settings.pttShortcut}
            </span>{' '}
            to dictate
          </span>
          <button
            type="button"
            onClick={createNote}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-[12.5px] font-medium cursor-pointer transition-opacity hover:opacity-90"
            style={{ backgroundColor: 'var(--btn-ink-bg)', color: 'var(--btn-ink-fg)' }}
          >
            <Plus className="w-3.5 h-3.5" /> New note
          </button>
        </div>
      </div>

      {/* Atmospheric Editorial Banner (Wispr Flow Scratchpad hero) */}
      <section className="banner-scratchpad relative rounded-2xl px-6 pt-6 pb-6 text-white overflow-hidden">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-6">
          <div className="space-y-3 max-w-lg">
            <h2 className="font-editorial text-[32px] leading-[1.15] font-normal text-white">
              For quick thoughts you want to come back to
            </h2>
            <p className="text-[13px] text-white/80 leading-relaxed">
              Drop a to-do list, polish a message before you send it, or brain dump an idea.
              Scratchpad is your local space to save, dictate, and refine.
            </p>
            <button
              type="button"
              onClick={createNote}
              className="mt-1 px-4 py-2 rounded-lg text-[12.5px] font-semibold bg-white text-[#18181A] hover:bg-white/90 cursor-pointer transition-colors"
            >
              Start new note
            </button>
          </div>

          {/* Floating Mini Note Mockup Preview (matches Flow Scratchpad banner) */}
          <div className="hidden md:block w-[230px] shrink-0 rounded-t-xl bg-white text-[#18181A] p-3.5 shadow-xl -mb-6 border border-black/10">
            <div className="flex items-center justify-between text-[10.5px] text-neutral-400 pb-2 border-b border-neutral-100">
              <span>Untitled</span>
              <span>+</span>
            </div>
            <p className="mt-2.5 text-[11.5px] leading-relaxed text-neutral-600">
              The core principle is speaking naturally without breaking flow — capture ideas first,
              polish later.
            </p>
          </div>
        </div>
      </section>

      {/* Active Note Editor */}
      {activeNote && (
        <section
          className="rounded-2xl border p-5 space-y-3"
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--border-strong)',
          }}
        >
          <div className="flex items-center justify-between gap-2">
            <input
              type="text"
              value={activeNote.title}
              onChange={(e) => updateActive({ title: e.target.value })}
              placeholder="Note title…"
              className="flex-1 text-[16px] font-semibold bg-transparent outline-none banglish-text"
            />
            <div className="flex items-center gap-1.5">
              {latestTranscript?.cleanedText && (
                <button
                  type="button"
                  onClick={() =>
                    updateActive({
                      body: activeNote.body
                        ? `${activeNote.body}\n${latestTranscript.cleanedText}`
                        : latestTranscript.cleanedText!,
                    })
                  }
                  title="Insert latest dictation"
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[12px] font-medium cursor-pointer"
                  style={{
                    backgroundColor: 'var(--btn-soft-bg)',
                    color: 'var(--text-primary)',
                  }}
                >
                  <ClipboardPaste className="w-3.5 h-3.5" /> Insert last
                </button>
              )}
              <button
                type="button"
                onClick={() => void onToggleDictation()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[12px] font-medium cursor-pointer"
                style={{
                  backgroundColor: isListening
                    ? 'var(--status-listening)'
                    : 'var(--btn-soft-bg)',
                  color: isListening ? '#FFFFFF' : 'var(--text-primary)',
                }}
              >
                {isListening ? (
                  <>
                    <Square className="w-3 h-3 fill-current" /> Stop
                  </>
                ) : (
                  <>
                    <Mic className="w-3 h-3" /> Dictate
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={() => void handleCopy(activeNote.id, activeNote.body)}
                title="Copy note"
                className="p-1.5 rounded-lg cursor-pointer hover:bg-[var(--bg-surface-hover)]"
                style={{ color: 'var(--text-secondary)' }}
              >
                {copiedId === activeNote.id ? (
                  <Check className="w-4 h-4 text-emerald-500" />
                ) : (
                  <Copy className="w-4 h-4" />
                )}
              </button>
              <button
                type="button"
                onClick={() => setActiveId(null)}
                title="Close editor"
                className="p-1.5 rounded-lg cursor-pointer hover:bg-[var(--bg-surface-hover)]"
                style={{ color: 'var(--text-muted)' }}
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          <textarea
            rows={7}
            autoFocus
            value={activeNote.body}
            onChange={(e) => updateActive({ body: e.target.value })}
            placeholder="Start typing or hold your Voispr shortcut to dictate directly here…"
            className="w-full text-[14px] banglish-text bg-transparent outline-none resize-y"
            style={{ color: 'var(--text-primary)' }}
          />
        </section>
      )}

      {/* Recents List */}
      <section className="space-y-3">
        <div
          className="border-b pb-2 flex items-center justify-between gap-2"
          style={{ borderColor: 'var(--border-subtle)' }}
        >
          <span className="text-[13.5px] font-medium">Recents</span>
          <div className="flex items-center gap-1">
            {showSearch && (
              <input
                type="text"
                autoFocus
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search notes…"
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
              title="Search notes"
              className="p-1.5 rounded-lg cursor-pointer hover:bg-[var(--bg-surface-hover)]"
              style={{ color: 'var(--text-muted)' }}
            >
              <Search className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={createNote}
              title="New note"
              className="p-1.5 rounded-lg cursor-pointer hover:bg-[var(--bg-surface-hover)]"
              style={{ color: 'var(--text-muted)' }}
            >
              <Plus className="w-4 h-4" />
            </button>
          </div>
        </div>

        {visible.length === 0 ? (
          <div className="py-12 text-center text-[13.5px]" style={{ color: 'var(--text-muted)' }}>
            No notes found
          </div>
        ) : (
          <div
            className="rounded-2xl border divide-y overflow-hidden"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-subtle)',
            }}
          >
            {visible.map((note) => (
              <div
                key={note.id}
                onClick={() => setActiveId(note.id)}
                className="group px-5 py-3.5 flex items-center justify-between gap-4 cursor-pointer transition-colors hover:bg-[var(--bg-surface-hover)]"
                style={{ borderColor: 'var(--border-subtle)' }}
              >
                <div className="min-w-0 flex-1 space-y-0.5">
                  <div className="text-[14px] font-medium truncate banglish-text">
                    {note.title || 'Untitled'}
                  </div>
                  <div
                    className="text-[12.5px] truncate banglish-text"
                    style={{ color: 'var(--text-muted)' }}
                  >
                    {note.body || 'Empty note'}
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <span className="text-[11.5px]" style={{ color: 'var(--text-muted)' }}>
                    {new Date(note.updatedAt).toLocaleDateString(undefined, {
                      month: 'short',
                      day: 'numeric',
                    })}
                  </span>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      deleteNote(note.id);
                    }}
                    title="Delete note"
                    className="p-1.5 rounded-lg opacity-0 group-hover:opacity-100 cursor-pointer hover:bg-black/5 dark:hover:bg-white/10"
                    style={{ color: 'var(--text-muted)' }}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
