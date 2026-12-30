import { useState } from 'react';
import { Code2, Mail, MessageCircle, Plus, Terminal, Trash2 } from 'lucide-react';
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

type StyleTab = 'styles' | 'apps' | 'cleanup';

const STYLE_CARDS: {
  id: StyleMode;
  title: string;
  subtitle: string;
  sample: string;
  avatarBg: string;
  avatarFg: string;
}[] = [
  {
    id: 'FORMAL',
    title: 'Formal.',
    subtitle: 'Caps + Punctuation',
    sample: 'Hey, are you free for lunch tomorrow? Let’s do 12 if that works for you.',
    avatarBg: '#EBD9FA',
    avatarFg: '#6D28D9',
  },
  {
    id: 'CASUAL',
    title: 'Casual',
    subtitle: 'Caps + Less punctuation',
    sample: 'Hey are you free for lunch tomorrow? Let’s do 12 if that works for you',
    avatarBg: '#FBCFE8',
    avatarFg: '#9D174D',
  },
  {
    id: 'CLEAN_AUTO',
    title: 'Clean & Natural',
    subtitle: 'Natural Banglish + Grammar',
    sample: 'আজকে standup call-এর পর API update-টা push করে দিচ্ছি, একটু চেক করে জানিও।',
    avatarBg: '#D1FAE5',
    avatarFg: '#065F46',
  },
  {
    id: 'TECHNICAL',
    title: 'Technical',
    subtitle: 'Strict code & CLI terms',
    sample: 'Run cargo clippy --all-targets before pushing the release branch to GitHub.',
    avatarBg: '#DBEAFE',
    avatarFg: '#1E40AF',
  },
];

export function StylePage({
  settings,
  rules,
  onPatchSettings,
  onRefreshRules,
  onError,
}: StylePageProps) {
  const [tab, setTab] = useState<StyleTab>('styles');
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
    <div className="space-y-5">
      <h1 className="text-[24px] font-semibold tracking-tight">Style</h1>

      {/* Underline Tab Bar (Wispr Flow Style tabs) */}
      <div
        className="border-b flex items-center gap-6"
        style={{ borderColor: 'var(--border-subtle)' }}
      >
        <button
          type="button"
          onClick={() => setTab('styles')}
          className="pb-2.5 text-[13px] font-medium border-b-2 cursor-pointer transition-colors"
          style={{
            borderColor: tab === 'styles' ? 'var(--text-primary)' : 'transparent',
            color: tab === 'styles' ? 'var(--text-primary)' : 'var(--text-secondary)',
          }}
        >
          Default style
        </button>

        <button
          type="button"
          onClick={() => setTab('apps')}
          className="pb-2.5 text-[13px] font-medium border-b-2 cursor-pointer transition-colors"
          style={{
            borderColor: tab === 'apps' ? 'var(--text-primary)' : 'transparent',
            color: tab === 'apps' ? 'var(--text-primary)' : 'var(--text-secondary)',
          }}
        >
          App overrides {rules.length > 0 ? `(${rules.length})` : ''}
        </button>

        <button
          type="button"
          onClick={() => setTab('cleanup')}
          className="pb-2.5 text-[13px] font-medium border-b-2 cursor-pointer transition-colors inline-flex items-center gap-2"
          style={{
            borderColor: tab === 'cleanup' ? 'var(--text-primary)' : 'transparent',
            color: tab === 'cleanup' ? 'var(--text-primary)' : 'var(--text-secondary)',
          }}
        >
          <span>Auto cleanup</span>
          <span
            className="text-[10.5px] font-semibold px-1.5 py-0.5 rounded"
            style={{
              backgroundColor: 'var(--accent-lavender)',
              color: 'var(--accent-lavender-fg)',
            }}
          >
            Smart
          </span>
        </button>
      </div>

      {/* TAB 1: DEFAULT STYLE CARDS */}
      {tab === 'styles' && (
        <div className="space-y-5">
          {/* Atmospheric Banner with App Icon Cluster */}
          <section className="banner-style rounded-2xl px-6 py-5 text-white flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <h2 className="font-editorial text-[28px] leading-tight font-normal text-white">
                This style applies across your apps
              </h2>
              <p className="text-[12.5px] text-white/80">
                Shapes capitalization, punctuation, and Banglish polish automatically.
              </p>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {[
                { icon: MessageCircle, bg: '#22C55E', label: 'Chat' },
                { icon: Mail, bg: '#3B82F6', label: 'Email' },
                { icon: Code2, bg: '#6366F1', label: 'Code' },
                { icon: Terminal, bg: '#EC4899', label: 'Terminal' },
              ].map(({ icon: Icon, bg, label }) => (
                <div
                  key={label}
                  title={label}
                  className="w-10 h-10 rounded-full flex items-center justify-center ring-4 ring-white/15"
                  style={{ backgroundColor: bg }}
                >
                  <Icon className="w-4 h-4 text-white" />
                </div>
              ))}
              <button
                type="button"
                onClick={() => setTab('apps')}
                title="Add app override"
                className="w-10 h-10 rounded-full flex items-center justify-center bg-white/20 hover:bg-white/30 backdrop-blur-sm cursor-pointer transition-colors"
              >
                <Plus className="w-4 h-4 text-white" />
              </button>
            </div>
          </section>

          {/* Tall Visual Preview Cards (matching Flow's Style cards) */}
          <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
            {STYLE_CARDS.map((card) => {
              const active = settings.styleMode === card.id;
              return (
                <button
                  key={card.id}
                  type="button"
                  onClick={() => void onPatchSettings({ styleMode: card.id })}
                  className="card-interactive text-left rounded-2xl p-4 flex flex-col justify-between min-h-[250px] cursor-pointer"
                  style={{
                    backgroundColor: 'var(--bg-surface)',
                    border: active
                      ? '2px solid #9366C9'
                      : '1px solid var(--border-subtle)',
                  }}
                >
                  <div className="space-y-0.5">
                    <div className="text-[14.5px] font-semibold">{card.title}</div>
                    <div className="text-[12px]" style={{ color: 'var(--text-secondary)' }}>
                      {card.subtitle}
                    </div>
                  </div>

                  {/* Chat Message Bubble Preview */}
                  <div className="mt-6 space-y-2.5">
                    <div
                      className="rounded-xl p-3 text-[12.5px] leading-relaxed banglish-text"
                      style={{
                        backgroundColor: 'var(--bg-surface-subtle)',
                        color: 'var(--text-primary)',
                      }}
                    >
                      {card.sample}
                    </div>
                    <div className="flex justify-end">
                      <span
                        className="w-8 h-8 rounded-full flex items-center justify-center text-[12px] font-semibold"
                        style={{ backgroundColor: card.avatarBg, color: card.avatarFg }}
                      >
                        V
                      </span>
                    </div>
                  </div>
                </button>
              );
            })}
          </section>
        </div>
      )}

      {/* TAB 2: APP OVERRIDES */}
      {tab === 'apps' && (
        <section className="space-y-4">
          <p className="text-[13px]" style={{ color: 'var(--text-secondary)' }}>
            Automatically switch tone when dictating inside specific desktop applications.
          </p>

          <form
            onSubmit={(e) => void handleAddRule(e)}
            className="rounded-2xl border p-4 flex flex-col sm:flex-row gap-2.5"
            style={{
              backgroundColor: 'var(--bg-surface-subtle)',
              borderColor: 'var(--border-subtle)',
            }}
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
              className="text-[12.5px] font-medium px-3 py-2 rounded-xl border outline-none"
              style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-strong)' }}
            >
              <option value="TECHNICAL">Technical</option>
              <option value="CASUAL">Casual</option>
              <option value="FORMAL">Formal</option>
              <option value="CLEAN_AUTO">Clean & Natural</option>
            </select>
            <button
              type="submit"
              className="inline-flex items-center justify-center gap-1 px-4 py-2 rounded-lg text-[12.5px] font-medium cursor-pointer shrink-0"
              style={{ backgroundColor: 'var(--btn-ink-bg)', color: 'var(--btn-ink-fg)' }}
            >
              <Plus className="w-3.5 h-3.5" /> Add
            </button>
          </form>

          <div
            className="rounded-2xl border divide-y overflow-hidden"
            style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
          >
            {rules.length === 0 ? (
              <div className="py-10 text-center text-[13px]" style={{ color: 'var(--text-muted)' }}>
                No app overrides yet. Add VS Code, Slack, or Gmail above.
              </div>
            ) : (
              rules.map((r) => (
                <div
                  key={r.id}
                  className="group px-5 py-3.5 flex items-center justify-between gap-3"
                  style={{ borderColor: 'var(--border-subtle)' }}
                >
                  <div className="flex items-center gap-2.5">
                    <span className="text-[13.5px] font-medium">{r.displayName}</span>
                    <span
                      className="text-[11.5px] font-mono-code px-2 py-0.5 rounded-md"
                      style={{
                        backgroundColor: 'var(--bg-surface-subtle)',
                        color: 'var(--text-muted)',
                      }}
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
              ))
            )}
          </div>
        </section>
      )}

      {/* TAB 3: AUTO CLEANUP */}
      {tab === 'cleanup' && (
        <section
          className="rounded-2xl divide-y overflow-hidden"
          style={{ backgroundColor: 'var(--bg-surface-subtle)' }}
        >
          <div
            className="px-5 py-4 flex items-center justify-between gap-4"
            style={{ borderColor: 'var(--border-subtle)' }}
          >
            <div>
              <div className="text-[13.5px] font-medium">Remove filler words</div>
              <div className="text-[12px]" style={{ color: 'var(--text-secondary)' }}>
                Strips “um”, “uh”, and hesitant Bangla fillers (“ইয়ে”, “মানে”, “আসলে”).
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
              <div className="text-[12px]" style={{ color: 'var(--text-secondary)' }}>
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
              <div className="text-[12px]" style={{ color: 'var(--text-secondary)' }}>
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
      )}
    </div>
  );
}
