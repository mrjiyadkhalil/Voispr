import { invoke } from '@tauri-apps/api/core';
import { listen, type UnlistenFn } from '@tauri-apps/api/event';
import type {
  AiProvider,
  AppSettings,
  AudioDeviceInfo,
  ConnectionTestResult,
  DailyStat,
  DictationStatePayload,
  DictionaryEntry,
  ProviderKeyStatus,
  Snippet,
  StyleRule,
  TranscriptRecord,
} from './types';

export function isTauriRuntime(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof (window as unknown as { __TAURI_INTERNALS__?: { invoke?: unknown } })
      .__TAURI_INTERNALS__?.invoke === 'function'
  );
}

// ---------------------------------------------------------------------------
// Browser-only preview store (used only when opened outside Tauri webview,
// e.g. `npm run dev` in Chrome/Edge for UI inspection)
// ---------------------------------------------------------------------------
let mockSettings: AppSettings = {
  pipelineMode: 'two_step',
  sttProvider: 'groq',
  sttModel: 'whisper-large-v3-turbo',
  llmProvider: 'gemini',
  llmModel: 'gemini-2.5-flash',
  geminiAudioModel: 'gemini-2.5-flash',
  languageMode: 'BANGLISH_BN_EN',
  styleMode: 'CLEAN_AUTO',
  banglaDari: true,
  keepEnglishScriptInBanglish: true,
  removeFillers: true,
  autoSelfCorrection: true,
  smartLists: true,
  autoPaste: true,
  restoreClipboard: true,
  trimSilence: true,
  soundCues: true,
  audioDeviceName: null,
  audioRetentionDays: 14,
  pttShortcut: 'Ctrl+Win',
  handsFreeShortcut: 'Ctrl+Win+Space',
  pasteLastShortcut: 'Alt+Shift+V',
  enableModifierPttHook: true,
  theme: 'light',
  pillVisibility: 'always',
  pillPosition: 'bottom_center',
};

let mockKeys: ProviderKeyStatus[] = [
  { provider: 'groq', configured: false, maskedHint: null },
  { provider: 'gemini', configured: false, maskedHint: null },
  { provider: 'soniox', configured: false, maskedHint: null },
];

let mockTranscripts: TranscriptRecord[] = [];
let mockDictionary: DictionaryEntry[] = [];
let mockSnippets: Snippet[] = [];
let mockStyleRules: StyleRule[] = [];
const mockStatsCache: DailyStat[] = [];

let mockState: DictationStatePayload = { phase: 'idle' };
const mockStateListeners = new Set<(payload: DictationStatePayload) => void>();
const mockHistoryListeners = new Set<(record: TranscriptRecord) => void>();

function emitMockState(next: DictationStatePayload) {
  mockState = next;
  mockStateListeners.forEach((fn) => fn(next));
}

export const api = {
  getDictationState: (): Promise<DictationStatePayload> =>
    isTauriRuntime()
      ? invoke<DictationStatePayload>('get_dictation_state')
      : Promise.resolve(mockState),

  startHandsFree: (): Promise<void> => {
    if (isTauriRuntime()) return invoke<void>('start_hands_free');
    emitMockState({
      phase: 'listening',
      mode: 'hands_free',
      startedAtMs: Date.now(),
      languageMode: mockSettings.languageMode,
    });
    return Promise.resolve();
  },

  stopDictation: (): Promise<TranscriptRecord | null> => {
    if (isTauriRuntime()) return invoke<TranscriptRecord | null>('stop_dictation');
    emitMockState({ phase: 'idle' });
    return Promise.resolve(null);
  },

  cancelDictation: (): Promise<void> => {
    if (isTauriRuntime()) return invoke<void>('cancel_dictation');
    emitMockState({ phase: 'idle' });
    return Promise.resolve();
  },

  pasteLastTranscript: (): Promise<string> =>
    isTauriRuntime() ? invoke<string>('paste_last_transcript') : Promise.resolve(''),

  retryTranscript: (transcriptId: string): Promise<TranscriptRecord> =>
    isTauriRuntime()
      ? invoke<TranscriptRecord>('retry_transcript', { transcriptId })
      : Promise.resolve(mockTranscripts.find((t) => t.id === transcriptId) ?? mockTranscripts[0]),

  cycleLanguageMode: (): Promise<string> =>
    isTauriRuntime() ? invoke<string>('cycle_language_mode') : Promise.resolve(mockSettings.languageMode),

  listAudioDevices: (): Promise<AudioDeviceInfo[]> =>
    isTauriRuntime()
      ? invoke<AudioDeviceInfo[]>('list_audio_devices')
      : Promise.resolve([{ name: 'Default Microphone', isDefault: true }]),

  setPillExpanded: (expanded: boolean): Promise<void> =>
    isTauriRuntime() ? invoke<void>('set_pill_expanded', { expanded }) : Promise.resolve(),

  hidePillTemporarily: (minutes: number): Promise<void> =>
    isTauriRuntime() ? invoke<void>('hide_pill_temporarily', { minutes }) : Promise.resolve(),

  openDashboardSection: (section: string): Promise<void> =>
    isTauriRuntime() ? invoke<void>('open_dashboard_section', { section }) : Promise.resolve(),

  saveApiKey: (provider: AiProvider, apiKey: string): Promise<ProviderKeyStatus> => {
    if (isTauriRuntime()) return invoke<ProviderKeyStatus>('save_api_key', { provider, apiKey });
    const status: ProviderKeyStatus = {
      provider,
      configured: true,
      maskedHint: `${apiKey.slice(0, 4)}••••${apiKey.slice(-4)}`,
    };
    mockKeys = mockKeys.map((k) => (k.provider === provider ? status : k));
    return Promise.resolve(status);
  },

  deleteApiKey: (provider: AiProvider): Promise<ProviderKeyStatus> => {
    if (isTauriRuntime()) return invoke<ProviderKeyStatus>('delete_api_key', { provider });
    const status: ProviderKeyStatus = { provider, configured: false, maskedHint: null };
    mockKeys = mockKeys.map((k) => (k.provider === provider ? status : k));
    return Promise.resolve(status);
  },

  getAllKeyStatuses: (): Promise<ProviderKeyStatus[]> =>
    isTauriRuntime() ? invoke<ProviderKeyStatus[]>('get_all_key_statuses') : Promise.resolve([...mockKeys]),

  testProviderConnection: (provider: AiProvider): Promise<ConnectionTestResult> =>
    isTauriRuntime()
      ? invoke<ConnectionTestResult>('test_provider_connection', { provider })
      : Promise.resolve({ provider, ok: true, latencyMs: 185 }),

  getSettings: (): Promise<AppSettings> =>
    isTauriRuntime() ? invoke<AppSettings>('get_settings') : Promise.resolve({ ...mockSettings }),

  updateSettings: (settings: AppSettings): Promise<AppSettings> => {
    if (isTauriRuntime()) return invoke<AppSettings>('update_settings', { settings });
    mockSettings = { ...settings };
    return Promise.resolve({ ...mockSettings });
  },

  getDataDirPath: (): Promise<string> =>
    isTauriRuntime() ? invoke<string>('get_data_dir_path') : Promise.resolve('Browser Preview Mode'),

  openDataDir: (): Promise<void> =>
    isTauriRuntime() ? invoke<void>('open_data_dir') : Promise.resolve(),

  exportUserData: (): Promise<string> =>
    isTauriRuntime()
      ? invoke<string>('export_user_data')
      : Promise.resolve(JSON.stringify({ transcripts: mockTranscripts, dictionary: mockDictionary, snippets: mockSnippets }, null, 2)),

  listTranscripts: (query?: string, limit = 50): Promise<TranscriptRecord[]> => {
    if (isTauriRuntime()) {
      return invoke<TranscriptRecord[]>('list_transcripts', { query: query ?? null, limit });
    }
    const q = query?.trim().toLowerCase();
    const list = q
      ? mockTranscripts.filter(
          (t) =>
            (t.cleanedText?.toLowerCase().includes(q) ?? false) ||
            (t.rawText?.toLowerCase().includes(q) ?? false),
        )
      : mockTranscripts;
    return Promise.resolve(list.slice(0, limit));
  },

  deleteTranscript: (id: string): Promise<void> => {
    if (isTauriRuntime()) return invoke<void>('delete_transcript', { id });
    mockTranscripts = mockTranscripts.filter((t) => t.id !== id);
    return Promise.resolve();
  },

  listDailyStats: (days = 30): Promise<DailyStat[]> =>
    isTauriRuntime()
      ? invoke<DailyStat[]>('list_daily_stats', { days })
      : Promise.resolve(mockStatsCache.slice(0, days)),

  readTranscriptAudioB64: (id: string): Promise<string> =>
    isTauriRuntime() ? invoke<string>('read_transcript_audio_b64', { id }) : Promise.resolve(''),

  clearAllHistory: (): Promise<void> => {
    if (isTauriRuntime()) return invoke<void>('clear_all_history');
    mockTranscripts = [];
    return Promise.resolve();
  },

  listDictionary: (): Promise<DictionaryEntry[]> =>
    isTauriRuntime() ? invoke<DictionaryEntry[]>('list_dictionary') : Promise.resolve([...mockDictionary]),

  addDictionaryEntry: (
    spokenVariant: string | null,
    canonicalTerm: string,
  ): Promise<DictionaryEntry> => {
    if (isTauriRuntime()) {
      return invoke<DictionaryEntry>('add_dictionary_entry', { spokenVariant, canonicalTerm });
    }
    const entry: DictionaryEntry = {
      id: `d_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      spokenVariant,
      canonicalTerm,
      source: 'manual',
      createdAt: Date.now(),
    };
    mockDictionary = [entry, ...mockDictionary];
    return Promise.resolve(entry);
  },

  deleteDictionaryEntry: (id: string): Promise<void> => {
    if (isTauriRuntime()) return invoke<void>('delete_dictionary_entry', { id });
    mockDictionary = mockDictionary.filter((e) => e.id !== id);
    return Promise.resolve();
  },

  listSnippets: (): Promise<Snippet[]> =>
    isTauriRuntime() ? invoke<Snippet[]>('list_snippets') : Promise.resolve([...mockSnippets]),

  upsertSnippet: (
    id: string | null,
    triggerPhrase: string,
    expansionText: string,
    exactOnly: boolean,
  ): Promise<Snippet> => {
    if (isTauriRuntime()) {
      return invoke<Snippet>('upsert_snippet', { id, triggerPhrase, expansionText, exactOnly });
    }
    const now = Date.now();
    const item: Snippet = {
      id: id ?? `s_${now}`,
      triggerPhrase,
      expansionText,
      exactOnly,
      createdAt: now,
      updatedAt: now,
    };
    mockSnippets = id
      ? mockSnippets.map((s) => (s.id === id ? item : s))
      : [item, ...mockSnippets];
    return Promise.resolve(item);
  },

  deleteSnippet: (id: string): Promise<void> => {
    if (isTauriRuntime()) return invoke<void>('delete_snippet', { id });
    mockSnippets = mockSnippets.filter((s) => s.id !== id);
    return Promise.resolve();
  },

  listStyleRules: (): Promise<StyleRule[]> =>
    isTauriRuntime() ? invoke<StyleRule[]>('list_style_rules') : Promise.resolve([...mockStyleRules]),

  upsertStyleRule: (
    id: string | null,
    appMatch: string,
    displayName: string,
    styleMode: string,
    languageOverride: string | null,
  ): Promise<StyleRule> => {
    if (isTauriRuntime()) {
      return invoke<StyleRule>('upsert_style_rule', {
        id,
        appMatch,
        displayName,
        styleMode,
        languageOverride,
      });
    }
    const rule: StyleRule = {
      id: id ?? `r_${Date.now()}`,
      appMatch,
      displayName,
      styleMode,
      languageOverride,
    };
    mockStyleRules = id
      ? mockStyleRules.map((r) => (r.id === id ? rule : r))
      : [rule, ...mockStyleRules];
    return Promise.resolve(rule);
  },

  deleteStyleRule: (id: string): Promise<void> => {
    if (isTauriRuntime()) return invoke<void>('delete_style_rule', { id });
    mockStyleRules = mockStyleRules.filter((r) => r.id !== id);
    return Promise.resolve();
  },
};

const noopUnlisten: UnlistenFn = () => {};

export function onDictationState(
  handler: (payload: DictationStatePayload) => void,
): Promise<UnlistenFn> {
  if (!isTauriRuntime()) {
    mockStateListeners.add(handler);
    return Promise.resolve(() => {
      mockStateListeners.delete(handler);
    });
  }
  return listen<DictationStatePayload>('voispr://state', (e) => handler(e.payload));
}

export function onAudioLevel(handler: (rms: number) => void): Promise<UnlistenFn> {
  if (!isTauriRuntime()) return Promise.resolve(noopUnlisten);
  return listen<number>('pill://audio-level', (e) => handler(e.payload));
}

export function onHistoryUpdated(
  handler: (record: TranscriptRecord) => void,
): Promise<UnlistenFn> {
  if (!isTauriRuntime()) {
    mockHistoryListeners.add(handler);
    return Promise.resolve(() => {
      mockHistoryListeners.delete(handler);
    });
  }
  return listen<TranscriptRecord>('voispr://history-updated', (e) => handler(e.payload));
}

export function onSettingsUpdated(
  handler: (settings: AppSettings) => void,
): Promise<UnlistenFn> {
  if (!isTauriRuntime()) return Promise.resolve(noopUnlisten);
  return listen<AppSettings>('voispr://settings-updated', (e) => handler(e.payload));
}

export function onNavigate(handler: (section: string) => void): Promise<UnlistenFn> {
  if (!isTauriRuntime()) return Promise.resolve(noopUnlisten);
  return listen<string>('voispr://navigate', (e) => handler(e.payload));
}

export function formatError(err: unknown): string {
  if (typeof err === 'object' && err !== null && 'message' in err) {
    return String((err as { message: unknown }).message);
  }
  return String(err);
}
