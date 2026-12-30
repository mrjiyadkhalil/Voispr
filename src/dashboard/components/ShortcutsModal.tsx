import { useEffect, useState } from 'react';
import { Pencil, X } from 'lucide-react';
import type { AppSettings } from '../../lib/types';

interface ShortcutsModalProps {
  settings: AppSettings;
  onPatchSettings: (patch: Partial<AppSettings>) => Promise<void>;
  onClose: () => void;
}

type EditableField = 'pttShortcut' | 'handsFreeShortcut' | 'pasteLastShortcut';

function parseShortcutTokens(shortcut: string): string[] {
  return shortcut
    .split('+')
    .map((s) => s.trim())
    .filter(Boolean);
}

function formatKeyEvent(e: KeyboardEvent): string | null {
  const parts: string[] = [];
  if (e.ctrlKey) parts.push('Ctrl');
  if (e.metaKey) parts.push('Win');
  if (e.altKey) parts.push('Alt');
  if (e.shiftKey) parts.push('Shift');

  const key = e.key;
  const isModOnly = ['Control', 'Meta', 'Alt', 'Shift'].includes(key);
  if (!isModOnly) {
    if (key === ' ') parts.push('Space');
    else if (key.length === 1) parts.push(key.toUpperCase());
    else parts.push(key);
  }

  if (parts.length === 0) return null;
  // Require either 2+ modifiers (e.g. Ctrl+Win) or modifier + key
  if (isModOnly && parts.length < 2) return null;
  return parts.join('+');
}

function WinGlyph() {
  return (
    <svg width="11" height="11" viewBox="0 0 12 12" fill="currentColor" aria-label="Win">
      <rect x="0.5" y="0.5" width="4.8" height="4.8" rx="0.6" />
      <rect x="6.7" y="0.5" width="4.8" height="4.8" rx="0.6" />
      <rect x="0.5" y="6.7" width="4.8" height="4.8" rx="0.6" />
      <rect x="6.7" y="6.7" width="4.8" height="4.8" rx="0.6" />
    </svg>
  );
}

function KeyCapBadge({ token }: { token: string }) {
  const normalized = token.toLowerCase();
  const isWin =
    normalized === 'win' ||
    normalized === 'super' ||
    normalized === 'meta' ||
    normalized === 'cmd';

  return (
    <span
      className="inline-flex items-center justify-center min-w-[26px] h-[26px] px-2 rounded-md text-[12px] font-medium border"
      style={{
        backgroundColor: 'var(--bg-surface-subtle)',
        borderColor: 'var(--border-subtle)',
        color: 'var(--text-primary)',
      }}
    >
      {isWin ? <WinGlyph /> : token}
    </span>
  );
}

export function ShortcutsModal({
  settings,
  onPatchSettings,
  onClose,
}: ShortcutsModalProps) {
  const [recordingField, setRecordingField] = useState<EditableField | null>(null);

  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (!recordingField) {
        if (e.key === 'Escape') onClose();
        return;
      }

      e.preventDefault();
      e.stopPropagation();

      if (e.key === 'Escape') {
        setRecordingField(null);
        return;
      }

      const combo = formatKeyEvent(e);
      if (combo) {
        const patch: Partial<AppSettings> = { [recordingField]: combo };
        if (recordingField === 'pttShortcut') {
          patch.enableModifierPttHook = combo === 'Ctrl+Win';
        }
        void onPatchSettings(patch);
        setRecordingField(null);
      }
    }

    window.addEventListener('keydown', handleKeyDown, true);
    return () => window.removeEventListener('keydown', handleKeyDown, true);
  }, [recordingField, onPatchSettings, onClose]);

  async function handleResetDefaults() {
    setRecordingField(null);
    await onPatchSettings({
      pttShortcut: 'Ctrl+Win',
      handsFreeShortcut: 'Ctrl+Win+Space',
      pasteLastShortcut: 'Alt+Shift+V',
      enableModifierPttHook: true,
    });
  }

  const pttDisplay = settings.enableModifierPttHook ? 'Ctrl+Win' : settings.pttShortcut;

  const rows: {
    field?: EditableField;
    title: string;
    desc: string;
    shortcut: string;
    readOnly?: boolean;
  }[] = [
    {
      field: 'pttShortcut',
      title: 'Push to talk',
      desc: 'Hold to say something short',
      shortcut: pttDisplay,
    },
    {
      field: 'handsFreeShortcut',
      title: 'Hands-free mode',
      desc: 'Dictate hands-free by pressing this hotkey to start and stop',
      shortcut: settings.handsFreeShortcut,
    },
    {
      field: 'pasteLastShortcut',
      title: 'Paste last transcript',
      desc: 'Paste the last thing you dictated',
      shortcut: settings.pasteLastShortcut,
    },
    {
      title: 'Cancel',
      desc: 'Dismiss dictation and notifications',
      shortcut: 'esc',
      readOnly: true,
    },
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/30 backdrop-blur-[2px] animate-backdrop-enter"
      onClick={onClose}
    >
      <div
        className="w-full max-w-[600px] rounded-2xl border shadow-2xl overflow-hidden flex flex-col max-h-[85vh] animate-modal-enter"
        style={{
          backgroundColor: 'var(--bg-surface)',
          borderColor: 'var(--border-subtle)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-6 pt-6 pb-4 flex items-start justify-between gap-4">
          <div className="space-y-1">
            <h2 className="text-[18px] font-semibold tracking-tight">Shortcuts</h2>
            <p className="text-[13px]" style={{ color: 'var(--text-secondary)' }}>
              Choose your preferred shortcuts for using Voispr.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close shortcuts"
            className="p-1.5 rounded-lg cursor-pointer hover:bg-[var(--bg-surface-hover)]"
            style={{ color: 'var(--text-secondary)' }}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Shortcut Rows */}
        <div className="flex-1 overflow-y-auto px-6 pb-4 space-y-3">
          {rows.map((row) => {
            const isRecording = row.field !== undefined && recordingField === row.field;
            const tokens = parseShortcutTokens(row.shortcut);

            return (
              <div
                key={row.title}
                className="rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                style={{ backgroundColor: 'var(--bg-surface-subtle)' }}
              >
                <div className="space-y-0.5 max-w-[240px]">
                  <div className="text-[13.5px] font-semibold">{row.title}</div>
                  <div className="text-[12px] leading-snug" style={{ color: 'var(--text-secondary)' }}>
                    {row.desc}
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    disabled={row.readOnly}
                    onClick={() => {
                      if (row.field) {
                        setRecordingField(isRecording ? null : row.field);
                      }
                    }}
                    className="min-w-[216px] px-3 py-2 rounded-xl border flex items-center justify-between gap-3 transition-colors disabled:cursor-default cursor-pointer"
                    style={{
                      backgroundColor: 'var(--bg-surface)',
                      borderColor: isRecording
                        ? 'var(--accent-primary)'
                        : 'var(--border-subtle)',
                    }}
                  >
                    <div className="flex items-center gap-1.5">
                      {isRecording ? (
                        <span
                          className="text-[12px] font-medium"
                          style={{ color: 'var(--accent-primary)' }}
                        >
                          Press keys… (Esc to cancel)
                        </span>
                      ) : (
                        tokens.map((tok, i) => <KeyCapBadge key={`${tok}-${i}`} token={tok} />)
                      )}
                    </div>

                    {!row.readOnly && (
                      <Pencil
                        className="w-3.5 h-3.5 shrink-0"
                        style={{
                          color: isRecording ? 'var(--accent-primary)' : 'var(--text-muted)',
                        }}
                      />
                    )}
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        {/* Footer */}
        <div
          className="px-6 py-4 border-t flex items-center justify-between"
          style={{ borderColor: 'var(--border-subtle)' }}
        >
          <button
            type="button"
            onClick={() => void handleResetDefaults()}
            className="px-4 py-2 rounded-lg text-[13px] font-medium cursor-pointer transition-colors"
            style={{
              backgroundColor: 'var(--btn-soft-bg)',
              color: 'var(--text-primary)',
            }}
          >
            Reset to default
          </button>

          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2 rounded-lg text-[13px] font-medium cursor-pointer transition-opacity hover:opacity-90"
            style={{
              backgroundColor: 'var(--btn-ink-bg)',
              color: 'var(--btn-ink-fg)',
            }}
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
