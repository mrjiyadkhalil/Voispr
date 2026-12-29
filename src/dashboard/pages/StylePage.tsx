import { useState } from 'react';
import { Check, Plus, Trash2 } from 'lucide-react';
import { api, formatError } from '../../lib/tauri';
import type { AppSettings, StyleMode, StyleRule } from '../../lib/types';
import { ToggleSwitch } from '../components/ToggleSwitch';

interface StylePageProps {
  settings: AppSettings;
  rules: StyleRule[];
  onPatchSettings: (patch: Partial<AppSettings>) => Promise<void>;
  onRefreshRules: () => Promise<void>;
  onError: (msg: string) => void;
}

const STYLE_CARDS: {
  id: StyleMode;
  title: string;
  subtitle: string;
  sample: string;
}[] = [
  {
    id: 'CLEAN_AUTO',
    title: 'Clean & Natural',
    subtitle: 'Balanced grammar & punctuation',
    sample: '“আজকে standup call-এর পর API update-টা push করে দিচ্ছি।”',
  },
  {
    id: 'FORMAL',
    title: 'Formal',
    subtitle: 'Polished tone for email & docs',
    sample: '“Good afternoon, I have pushed the release build for your review.”',
  },
  {
    id: 'CASUAL',
    title: 'Casual',
    subtitle: 'Short & relaxed for chat apps',
    sample: '“hey just pushed the fix, lmk if it looks good”',
  },
  {
    id: 'TECHNICAL',
    title: 'Technical',
    subtitle: 'Strict code & CLI preservation',
    sample: '“Run `cargo clippy --all-targets` before tagging `v0.1.0`.”',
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
    <div className="space-y-7">
      <div>
        <h1 className="font-editorial text-[32px] leading-tight font-normal">Style</h1>
        <p className="text-[13.5px] mt-1" style={{ color: 'var(--text-secondary)' }}>
          Choose how Voispr shapes punctuation, capitalization, and tone across your apps.
        </p>
      </div>

      {/* Wispr Flow Visual Style Preview Cards */}
      <section className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
        {STYLE_CARDS.map((card) => {
          const active = settings.styleMode === card.id;
          return (
            <button
              key={card.id}
              type="button"
              onClick={() => void onPatchSettings({ styleMode: card.id })}
              className="text-left rounded-2xl border p-5 space-y-3 cursor-pointer transition-all"
              style={{
                backgroundColor: active ? 'var(--bg-cream-hero)' : 'var(--bg-surface)',
                borderColor: active ? 'var(--accent-primary)' : 'var(--border-subtle)',
              }}
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="text-[14.5px] font-semibold">{card.title}</div>
                  <div className="text-[12px]" style={{ color: 'var(--text-muted)' }}>
                    {card.subtitle}
                  </div>
                </div>
                {active && (
                  <span
                    className="w-5 h-5 rounded-full flex items-center justify-center shrink-0"
                    style={{ backgroundColor: 'var(--accent-primary)', color: '#FFFFFF' }}
                  >
                    <Check className="w-3 h-3" />
                  </span>
                )}
              </div>

              <div
                className="text-[12.5px] p-3 rounded-xl banglish-text"
                style={{
                  backgroundColor: 'var(--bg-sidebar)',
                  color: 'var(--text-secondary)',
                }}
              >
                {card.sample}
              </div>
            </button>
          );
        })}
      </section>

      {/* Formatting Intelligence Toggles */}
      <section
        className="rounded-2xl border divide-y overflow-hidden"
        style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
      >
        <div
          className="px-5 py-4 flex items-center justify-between gap-4"
          style={{ borderColor: 'var(--border-subtle)' }}
        >
          <div>
            <div className="text-[13.5px] font-medium">Remove filler words</div>
            <div className="text-[12px]" style={{ color: 'var(--text-muted)' }}>
              Automatically strips “um”, “uh”, and hesitant Bangla fillers (“ইয়ে”, “মানে”, “আসলে”).
            </div>
          </div>
          <ToggleSwitch
            checked={settings.removeFillers}
            onChange={(v) => void onPatchSettings({ removeFillers: v })}
            ariaLabel="Remove filler words"
          />
        </div>

        <div
          className="px-5 py-4 flex items-center justify-between gap-4"
          style={{ borderColor: 'var(--border-subtle)' }}
        >
          <div>
            <div className="text-[13.5px] font-medium">Auto self-correction</div>
            <div className="text-[12px]" style={{ color: 'var(--text-muted)' }}>
              Keeps only your final thought when you change your mind mid-sentence.
            </div>
          </div>
          <ToggleSwitch
            checked={settings.autoSelfCorrection}
            onChange={(v) => void onPatchSettings({ autoSelfCorrection: v })}
            ariaLabel="Auto self-correction"
          />
        </div>

        <div
          className="px-5 py-4 flex items-center justify-between gap-4"
          style={{ borderColor: 'var(--border-subtle)' }}
        >
          <div>
            <div className="text-[13.5px] font-medium">Smart lists</div>
            <div className="text-[12px]" style={{ color: 'var(--text-muted)' }}>
              Formats enumerated speech (“first…, second…, third…”) into clean lists.
            </div>
          </div>
          <ToggleSwitch
            checked={settings.smartLists}
            onChange={(v) => void onPatchSettings({ smartLists: v })}
            ariaLabel="Smart lists"
          />
        </div>
      </section>

      {/* Per-App Overrides */}
      <section className="space-y-3">
        <div>
          <h2 className="text-[14px] font-semibold">App-specific overrides</h2>
          <p className="text-[12px]" style={{ color: 'var(--text-muted)' }}>
            Automatically switch tone when dictating inside specific desktop apps.
          </p>
        </div>

        <form
          onSubmit={(e) => void handleAddRule(e)}
          className="rounded-2xl border p-3.5 flex flex-col sm:flex-row gap-2"
          style={{ backgroundColor: 'var(--bg-surface-subtle)', borderColor: 'var(--border-subtle)' }}
        >
          <input
            type="text"
            required
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
            placeholder="App name (e.g. VS Code)"
            className="flex-1 text-[13px] px-3 py-2 rounded-xl border outline-none"
            style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-strong)' }}
          />
          <input
            type="text"
            required
            value={appMatch}
            onChange={(e) => setAppMatch(e.target.value)}
            placeholder="Process match (e.g. code, slack)"
            className="flex-1 text-[13px] px-3 py-2 rounded-xl border outline-none font-mono-code"
            style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-strong)' }}
          />
          <select
            value={ruleStyle}
            onChange={(e) => setRuleStyle(e.target.value as StyleMode)}
            className="text-[12px] font-medium px-3 py-2 rounded-xl border outline-none"
            style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-strong)' }}
          >
            <option value="TECHNICAL">Technical</option>
            <option value="CASUAL">Casual</option>
            <option value="FORMAL">Formal</option>
            <option value="CLEAN_AUTO">Clean & Natural</option>
          </select>
          <button
            type="submit"
            className="inline-flex items-center justify-center gap-1 px-4 py-2 rounded-full text-[12.5px] font-medium cursor-pointer shrink-0"
            style={{ backgroundColor: 'var(--btn-ink-bg)', color: 'var(--btn-ink-fg)' }}
          >
            <Plus className="w-3.5 h-3.5" /> Add
          </button>
        </form>

        {rules.length > 0 && (
          <div
            className="rounded-2xl border divide-y overflow-hidden"
            style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
          >
            {rules.map((r) => (
              <div
                key={r.id}
                className="group px-4 py-3 flex items-center justify-between gap-3"
                style={{ borderColor: 'var(--border-subtle)' }}
              >
                <div className="flex items-center gap-2.5">
                  <span className="text-[13.5px] font-medium">{r.displayName}</span>
                  <span
                    className="text-[11.5px] font-mono-code px-2 py-0.5 rounded-md"
                    style={{ backgroundColor: 'var(--bg-sidebar)', color: 'var(--text-muted)' }}
                  >
                    {r.appMatch}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <span
                    className="text-[11.5px] font-medium px-2.5 py-0.5 rounded-full"
                    style={{
                      backgroundColor: 'var(--accent-soft)',
                      color: 'var(--accent-primary)',
                    }}
                  >
                    {r.styleMode}
                  </span>
                  <button
                    type="button"
                    onClick={() => void handleDeleteRule(r.id)}
                    className="p-1.5 rounded-lg opacity-0 group-hover:opacity-100 cursor-pointer"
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
