import { useState } from 'react';
import { Plus, Sparkles, Trash2 } from 'lucide-react';
import { api, formatError } from '../../lib/tauri';
import type { AppSettings, StyleMode, StyleRule } from '../../lib/types';

interface StylePageProps {
  settings: AppSettings;
  rules: StyleRule[];
  onPatchSettings: (patch: Partial<AppSettings>) => Promise<void>;
  onRefreshRules: () => Promise<void>;
  onError: (msg: string) => void;
}

const STYLE_CARDS: { id: StyleMode; title: string; desc: string }[] = [
  {
    id: 'CLEAN_AUTO',
    title: 'Clean Auto',
    desc: 'Natural prose, clean punctuation, and smart bullet lists.',
  },
  {
    id: 'FORMAL',
    title: 'Formal',
    desc: 'Full grammar and polished phrasing for emails and docs.',
  },
  {
    id: 'CASUAL',
    title: 'Casual Chat',
    desc: 'Concise, relaxed tone for Slack, Discord, and WhatsApp.',
  },
  {
    id: 'TECHNICAL',
    title: 'Technical',
    desc: 'Preserves English code identifiers, flags, and API terms strictly.',
  },
];

export function StylePage({
  settings,
  rules,
  onPatchSettings,
  onRefreshRules,
  onError,
}: StylePageProps) {
  const [appMatch, setAppMatch] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [ruleStyle, setRuleStyle] = useState<StyleMode>('TECHNICAL');

  async function handleAddRule(e: React.FormEvent) {
    e.preventDefault();
    if (!appMatch.trim() || !displayName.trim()) return;
    try {
      await api.upsertStyleRule(null, appMatch.trim(), displayName.trim(), ruleStyle, null);
      setAppMatch('');
      setDisplayName('');
      await onRefreshRules();
    } catch (err) {
      onError(formatError(err));
    }
  }

  async function handleDeleteRule(id: string) {
    try {
      await api.deleteStyleRule(id);
      await onRefreshRules();
    } catch (err) {
      onError(formatError(err));
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Style & Modes</h1>
        <p className="text-sm mt-0.5" style={{ color: 'var(--text-secondary)' }}>
          Control tone, formatting intelligence, and per-app rules across your desktop.
        </p>
      </div>

      {/* Default Style Cards */}
      <section className="space-y-2.5">
        <h2 className="text-xs font-semibold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
          Default Dictation Style
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {STYLE_CARDS.map((card) => {
            const active = settings.styleMode === card.id;
            return (
              <button
                key={card.id}
                type="button"
                onClick={() => void onPatchSettings({ styleMode: card.id })}
                className="text-left rounded-2xl border p-4 space-y-1.5 cursor-pointer transition-colors"
                style={{
                  backgroundColor: active ? 'var(--accent-soft)' : 'var(--bg-surface)',
                  borderColor: active ? 'var(--accent-primary)' : 'var(--border-subtle)',
                }}
              >
                <div className="flex items-center justify-between">
                  <span className="text-sm font-semibold">{card.title}</span>
                  {active && (
                    <span
                      className="w-2 h-2 rounded-full"
                      style={{ backgroundColor: 'var(--accent-primary)' }}
                    />
                  )}
                </div>
                <p className="text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                  {card.desc}
                </p>
              </button>
            );
          })}
        </div>
      </section>

      {/* Formatting Intelligence */}
      <section
        className="rounded-2xl border p-5 space-y-3.5"
        style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
      >
        <div className="flex items-center gap-2 text-sm font-semibold">
          <Sparkles className="w-4 h-4" style={{ color: 'var(--accent-primary)' }} />
          Formatting Intelligence
        </div>

        <label className="flex items-start gap-3 text-sm cursor-pointer">
          <input
            type="checkbox"
            className="mt-1"
            checked={settings.removeFillers}
            onChange={(e) => void onPatchSettings({ removeFillers: e.target.checked })}
          />
          <div>
            <div className="font-medium">Remove filler words</div>
            <div className="text-xs" style={{ color: 'var(--text-muted)' }}>
              Strips “um”, “uh”, “like” and hesitant Bangla fillers (“ইয়ে”, “মানে”, “আসলে”) when non-semantic.
            </div>
          </div>
        </label>

        <label className="flex items-start gap-3 text-sm cursor-pointer">
          <input
            type="checkbox"
            className="mt-1"
            checked={settings.autoSelfCorrection}
            onChange={(e) => void onPatchSettings({ autoSelfCorrection: e.target.checked })}
          />
          <div>
            <div className="font-medium">Auto self-correction</div>
            <div className="text-xs" style={{ color: 'var(--text-muted)' }}>
              Keeps only your final intended phrasing (“Tuesday, no wait, Thursday” → “Thursday”).
            </div>
          </div>
        </label>

        <label className="flex items-start gap-3 text-sm cursor-pointer">
          <input
            type="checkbox"
            className="mt-1"
            checked={settings.smartLists}
            onChange={(e) => void onPatchSettings({ smartLists: e.target.checked })}
          />
          <div>
            <div className="font-medium">Smart numbered & bulleted lists</div>
            <div className="text-xs" style={{ color: 'var(--text-muted)' }}>
              Automatically formats enumerated spoken items (“first…, second…, third…”) into lists.
            </div>
          </div>
        </label>
      </section>

      {/* App-Specific Overrides */}
      <section className="space-y-3">
        <h2 className="text-xs font-semibold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
          App-Specific Overrides
        </h2>

        <form
          onSubmit={(e) => void handleAddRule(e)}
          className="rounded-2xl border p-4 flex flex-col sm:flex-row gap-2.5"
          style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
        >
          <input
            type="text"
            required
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
            placeholder="Label (e.g. VS Code)"
            className="flex-1 text-sm px-3 py-2 rounded-xl border outline-none"
            style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-strong)' }}
          />
          <input
            type="text"
            required
            value={appMatch}
            onChange={(e) => setAppMatch(e.target.value)}
            placeholder="Process match (e.g. code, slack, gmail)"
            className="flex-1 text-sm px-3 py-2 rounded-xl border outline-none font-mono"
            style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-strong)' }}
          />
          <select
            value={ruleStyle}
            onChange={(e) => setRuleStyle(e.target.value as StyleMode)}
            className="text-xs px-3 py-2 rounded-xl border outline-none"
            style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-strong)' }}
          >
            <option value="TECHNICAL">Technical</option>
            <option value="CASUAL">Casual Chat</option>
            <option value="FORMAL">Formal</option>
            <option value="CLEAN_AUTO">Clean Auto</option>
          </select>
          <button
            type="submit"
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl text-xs font-medium text-white cursor-pointer shrink-0"
            style={{ backgroundColor: 'var(--accent-primary)' }}
          >
            <Plus className="w-3.5 h-3.5" /> Add App
          </button>
        </form>

        <div
          className="rounded-2xl border divide-y overflow-hidden"
          style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
        >
          {rules.length === 0 ? (
            <div className="p-6 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
              No app overrides configured yet. Add rules for VS Code, Slack, or Gmail above.
            </div>
          ) : (
            rules.map((r) => (
              <div
                key={r.id}
                className="px-4 py-3 flex items-center justify-between gap-3"
                style={{ borderColor: 'var(--border-subtle)' }}
              >
                <div className="flex items-center gap-2.5">
                  <span className="text-sm font-medium">{r.displayName}</span>
                  <span
                    className="text-xs font-mono px-2 py-0.5 rounded"
                    style={{ backgroundColor: 'var(--bg-canvas)', color: 'var(--text-muted)' }}
                  >
                    {r.appMatch}
                  </span>
                </div>
                <div className="flex items-center gap-2.5">
                  <span
                    className="text-xs font-medium px-2.5 py-0.5 rounded-full"
                    style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent-primary)' }}
                  >
                    {r.styleMode}
                  </span>
                  <button
                    type="button"
                    onClick={() => void handleDeleteRule(r.id)}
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
      </section>
    </div>
  );
}
