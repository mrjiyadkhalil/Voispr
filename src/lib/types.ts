export type AiProvider = 'groq' | 'gemini' | 'soniox';
export type PipelineMode = 'two_step' | 'gemini_direct_audio';
export type SttProvider = 'groq' | 'soniox';
export type LlmProvider = 'gemini' | 'groq' | 'none';
export type LanguageMode = 'BANGLISH_BN_EN' | 'ENGLISH_ONLY' | 'PURE_BANGLA' | 'AUTO';
export type StyleMode = 'CLEAN_AUTO' | 'FORMAL' | 'CASUAL' | 'TECHNICAL';
export type DictationMode = 'push_to_talk' | 'hands_free';

export interface ProviderKeyStatus {
  provider: AiProvider;
  configured: boolean;
  maskedHint: string | null;
}

export interface ConnectionTestResult {
  provider: AiProvider;
  ok: boolean;
  latencyMs: number;
}

export interface AudioDeviceInfo {
  name: string;
  isDefault: boolean;
}

export interface AppSettings {
  pipelineMode: PipelineMode;
  sttProvider: SttProvider;
  sttModel: string;
  llmProvider: LlmProvider;
  llmModel: string;
  geminiAudioModel: string;
  languageMode: LanguageMode;
  styleMode: StyleMode;
  banglaDari: boolean;
  keepEnglishScriptInBanglish: boolean;
  removeFillers: boolean;
  autoSelfCorrection: boolean;
  smartLists: boolean;
  autoPaste: boolean;
  restoreClipboard: boolean;
  trimSilence: boolean;
  soundCues: boolean;
  audioDeviceName: string | null;
  audioRetentionDays: number;
  pttShortcut: string;
  handsFreeShortcut: string;
  pasteLastShortcut: string;
  enableModifierPttHook: boolean;
  theme: string;
  pillVisibility: 'always' | 'active_only' | 'hidden' | string;
  pillPosition: 'bottom_center' | 'top_center' | 'bottom_left' | 'bottom_right' | string;
}

export interface TranscriptRecord {
  id: string;
  createdAt: number;
  status: 'completed' | 'failed' | 'offline_queued' | string;
  rawText: string | null;
  cleanedText: string | null;
  languageMode: string;
  styleMode: string;
  targetApp: string | null;
  sttProvider: string;
  llmProvider: string | null;
  audioPath: string | null;
  audioDurationMs: number;
  latencyMs: number;
  wordCount: number;
  errorMessage: string | null;
}

export interface DictionaryEntry {
  id: string;
  spokenVariant: string | null;
  canonicalTerm: string;
  source: string;
  createdAt: number;
}

export interface Snippet {
  id: string;
  triggerPhrase: string;
  expansionText: string;
  exactOnly: boolean;
  createdAt: number;
  updatedAt: number;
}

export interface StyleRule {
  id: string;
  appMatch: string;
  displayName: string;
  styleMode: StyleMode | string;
  languageOverride: string | null;
}

export type DashboardTab =
  | 'home'
  | 'insights'
  | 'history'
  | 'dictionary'
  | 'snippets'
  | 'style'
  | 'scratchpad'
  | 'settings';

export interface DailyStat {
  dateIso: string;
  wordCount: number;
  dictationCount: number;
  speakingMs: number;
}

export type DictationStatePayload =
  | { phase: 'idle' }
  | {
      phase: 'listening';
      mode: DictationMode;
      startedAtMs: number;
      languageMode: string;
    }
  | {
      phase: 'processing';
      languageMode: string;
    }
  | {
      phase: 'pasted';
      latencyMs: number;
      textPreview: string;
    }
  | {
      phase: 'error';
      code: string;
      message: string;
      canRetry: boolean;
      transcriptId: string | null;
    };

export interface VoisprErrorPayload {
  code: string;
  message: string;
}
