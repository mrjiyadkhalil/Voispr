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

export const api = {
  getDictationState: () => invoke<DictationStatePayload>('get_dictation_state'),
  startHandsFree: () => invoke<void>('start_hands_free'),
  stopDictation: () => invoke<TranscriptRecord | null>('stop_dictation'),
  cancelDictation: () => invoke<void>('cancel_dictation'),
  pasteLastTranscript: () => invoke<string>('paste_last_transcript'),
  retryTranscript: (transcriptId: string) =>
    invoke<TranscriptRecord>('retry_transcript', { transcriptId }),
  cycleLanguageMode: () => invoke<string>('cycle_language_mode'),
  listAudioDevices: () => invoke<AudioDeviceInfo[]>('list_audio_devices'),
  setPillExpanded: (expanded: boolean) => invoke<void>('set_pill_expanded', { expanded }),
  hidePillTemporarily: (minutes: number) => invoke<void>('hide_pill_temporarily', { minutes }),
  openDashboardSection: (section: string) => invoke<void>('open_dashboard_section', { section }),

  saveApiKey: (provider: AiProvider, apiKey: string) =>
    invoke<ProviderKeyStatus>('save_api_key', { provider, apiKey }),
  deleteApiKey: (provider: AiProvider) =>
    invoke<ProviderKeyStatus>('delete_api_key', { provider }),
  getAllKeyStatuses: () => invoke<ProviderKeyStatus[]>('get_all_key_statuses'),
  testProviderConnection: (provider: AiProvider) =>
    invoke<ConnectionTestResult>('test_provider_connection', { provider }),

  getSettings: () => invoke<AppSettings>('get_settings'),
  updateSettings: (settings: AppSettings) =>
    invoke<AppSettings>('update_settings', { settings }),
  getDataDirPath: () => invoke<string>('get_data_dir_path'),
  openDataDir: () => invoke<void>('open_data_dir'),
  exportUserData: () => invoke<string>('export_user_data'),

  listTranscripts: (query?: string, limit = 50) =>
    invoke<TranscriptRecord[]>('list_transcripts', { query: query ?? null, limit }),
  deleteTranscript: (id: string) => invoke<void>('delete_transcript', { id }),
  listDailyStats: (days = 30) => invoke<DailyStat[]>('list_daily_stats', { days }),
  readTranscriptAudioB64: (id: string) => invoke<string>('read_transcript_audio_b64', { id }),
  clearAllHistory: () => invoke<void>('clear_all_history'),

  listDictionary: () => invoke<DictionaryEntry[]>('list_dictionary'),
  addDictionaryEntry: (spokenVariant: string | null, canonicalTerm: string) =>
    invoke<DictionaryEntry>('add_dictionary_entry', { spokenVariant, canonicalTerm }),
  deleteDictionaryEntry: (id: string) => invoke<void>('delete_dictionary_entry', { id }),

  listSnippets: () => invoke<Snippet[]>('list_snippets'),
  upsertSnippet: (
    id: string | null,
    triggerPhrase: string,
    expansionText: string,
    exactOnly: boolean,
  ) => invoke<Snippet>('upsert_snippet', { id, triggerPhrase, expansionText, exactOnly }),
  deleteSnippet: (id: string) => invoke<void>('delete_snippet', { id }),

  listStyleRules: () => invoke<StyleRule[]>('list_style_rules'),
  upsertStyleRule: (
    id: string | null,
    appMatch: string,
    displayName: string,
    styleMode: string,
    languageOverride: string | null,
  ) =>
    invoke<StyleRule>('upsert_style_rule', {
      id,
      appMatch,
      displayName,
      styleMode,
      languageOverride,
    }),
  deleteStyleRule: (id: string) => invoke<void>('delete_style_rule', { id }),
};

export function onDictationState(
  handler: (payload: DictationStatePayload) => void,
): Promise<UnlistenFn> {
  return listen<DictationStatePayload>('voispr://state', (e) => handler(e.payload));
}

export function onAudioLevel(handler: (rms: number) => void): Promise<UnlistenFn> {
  return listen<number>('pill://audio-level', (e) => handler(e.payload));
}

export function onHistoryUpdated(
  handler: (record: TranscriptRecord) => void,
): Promise<UnlistenFn> {
  return listen<TranscriptRecord>('voispr://history-updated', (e) => handler(e.payload));
}

export function onSettingsUpdated(
  handler: (settings: AppSettings) => void,
): Promise<UnlistenFn> {
  return listen<AppSettings>('voispr://settings-updated', (e) => handler(e.payload));
}

export function onNavigate(handler: (section: string) => void): Promise<UnlistenFn> {
  return listen<string>('voispr://navigate', (e) => handler(e.payload));
}

export function formatError(err: unknown): string {
  if (typeof err === 'object' && err !== null && 'message' in err) {
    return String((err as { message: unknown }).message);
  }
  return String(err);
}
