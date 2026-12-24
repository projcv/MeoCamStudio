import React, { createContext, useCallback, useContext, useEffect, useMemo, useReducer, useRef } from 'react';
import { parseAndValidateScript, type ScriptValidationIssue } from '../../../pipeline/scriptParser';
import { generateDeterministicTimings } from '../../../pipeline/timingsGenerator';
import { buildFullShotPlan } from '../../../pipeline/planner';
import { PackManifestSchema, type ParsedScript, type ShotPlan, type Timings } from '../../../studio-core/src/schemas';
import storytellingManifestJson from '../../../studio-core/src/packs/storytelling/manifest.json';
import { applyTtsDurationsToTimings, type TtsAudioMap } from '../../studio/lipSync';
import { DEFAULT_CAPTION_STYLE, type CaptionStyleId } from '../../studio/karaokeCaption';
import type { StageLookDevSettings } from '../../stage/createStage';

const MANIFEST = PackManifestSchema.parse(storytellingManifestJson);

export interface EpisodeSummary {
  slug: string;
  hasScript: boolean;
  hasAudio: boolean;
  hasStage: boolean;
}

export interface StudioAppState {
  episodes: EpisodeSummary[];
  activeSlug: string;
  scriptMarkdown: string;
  scriptHash: string;
  saveState: 'idle' | 'saving' | 'saved' | 'conflict' | 'error';
  saveError: string | null;
  aspect: '9:16' | '16:9';
  outputFps: 30 | 60;
  quality: 'low' | 'mid' | 'high';
  captionStyle: CaptionStyleId;
  lookDev: StageLookDevSettings;
  lockedShots: string[];
  ttsMap: TtsAudioMap;
  theme: 'dark' | 'light';
  activeFrame: number;
  activeJobId: string | null;
  parsedScript: ParsedScript | null;
  issues: ScriptValidationIssue[];
  timings: Timings | null;
  plan: ShotPlan | null;
  toast: { message: string; tone: 'info' | 'success' | 'warning' | 'error' } | null;
}

type Action =
  | { type: 'SET_EPISODES'; episodes: EpisodeSummary[] }
  | { type: 'SET_ACTIVE_SLUG'; slug: string }
  | { type: 'SET_SCRIPT'; markdown: string; hash?: string }
  | { type: 'SET_SAVE_STATE'; state: StudioAppState['saveState']; error?: string | null }
  | { type: 'SET_ASPECT'; aspect: '9:16' | '16:9' }
  | { type: 'SET_FPS'; fps: 30 | 60 }
  | { type: 'SET_QUALITY'; quality: 'low' | 'mid' | 'high' }
  | { type: 'SET_CAPTION_STYLE'; style: CaptionStyleId }
  | { type: 'SET_LOOKDEV'; patch: Partial<StageLookDevSettings> }
  | { type: 'SET_TTS_MAP'; ttsMap: TtsAudioMap }
  | { type: 'SET_STAGE_CONFIG'; lockedShots: string[]; outputFps?: 30 | 60; captionStyle?: CaptionStyleId }
  | { type: 'SET_THEME'; theme: 'dark' | 'light' }
  | { type: 'SET_FRAME'; frame: number }
  | { type: 'SET_ACTIVE_JOB'; jobId: string | null }
  | { type: 'SET_TOAST'; toast: StudioAppState['toast'] };

function compileScript(markdown: string, ttsMap: TtsAudioMap): Pick<StudioAppState, 'parsedScript' | 'issues' | 'timings' | 'plan'> {
  if (!markdown.trim()) {
    return { parsedScript: null, issues: [], timings: null, plan: null };
  }
  const parsed = parseAndValidateScript(markdown, MANIFEST);
  if (!parsed.script) {
    return { parsedScript: null, issues: parsed.issues, timings: null, plan: null };
  }
  const baseTimings = generateDeterministicTimings(parsed.script);
  const finalTimings = Object.keys(ttsMap).length > 0
    ? applyTtsDurationsToTimings(baseTimings, ttsMap)
    : baseTimings;
  const plan = buildFullShotPlan(parsed.script, finalTimings, MANIFEST);
  return { parsedScript: parsed.script, issues: parsed.issues, timings: finalTimings, plan };
}

function reducer(state: StudioAppState, action: Action): StudioAppState {
  switch (action.type) {
    case 'SET_EPISODES':
      return { ...state, episodes: action.episodes };
    case 'SET_ACTIVE_SLUG':
      return { ...state, activeSlug: action.slug, activeFrame: 0, saveState: 'idle', saveError: null };
    case 'SET_SCRIPT': {
      const compiled = compileScript(action.markdown, state.ttsMap);
      return {
        ...state,
        scriptMarkdown: action.markdown,
        scriptHash: action.hash ?? state.scriptHash,
        ...compiled,
      };
    }
    case 'SET_SAVE_STATE':
      return { ...state, saveState: action.state, saveError: action.error ?? null };
    case 'SET_ASPECT':
      return { ...state, aspect: action.aspect };
    case 'SET_FPS':
      return { ...state, outputFps: action.fps };
    case 'SET_QUALITY':
      return { ...state, quality: action.quality };
    case 'SET_CAPTION_STYLE':
      return { ...state, captionStyle: action.style };
    case 'SET_LOOKDEV':
      return { ...state, lookDev: { ...state.lookDev, ...action.patch } };
    case 'SET_TTS_MAP': {
      const compiled = compileScript(state.scriptMarkdown, action.ttsMap);
      return { ...state, ttsMap: action.ttsMap, ...compiled };
    }
    case 'SET_STAGE_CONFIG':
      return {
        ...state,
        lockedShots: action.lockedShots,
        outputFps: action.outputFps ?? state.outputFps,
        captionStyle: action.captionStyle ?? state.captionStyle,
      };
    case 'SET_THEME':
      return { ...state, theme: action.theme };
    case 'SET_FRAME':
      return { ...state, activeFrame: Math.max(0, action.frame) };
    case 'SET_ACTIVE_JOB':
      return { ...state, activeJobId: action.jobId };
    case 'SET_TOAST':
      return { ...state, toast: action.toast };
    default:
      return state;
  }
}

const INITIAL_STATE: StudioAppState = {
  episodes: [],
  activeSlug: 'demo-30s',
  scriptMarkdown: '',
  scriptHash: '',
  saveState: 'idle',
  saveError: null,
  aspect: '9:16',
  outputFps: 30,
  quality: 'mid',
  captionStyle: DEFAULT_CAPTION_STYLE,
  lookDev: { steppedTwos: true, lineBoil: true, fx2d: true, postFx: false },
  lockedShots: [],
  ttsMap: {},
  theme: 'dark',
  activeFrame: 0,
  activeJobId: null,
  parsedScript: null,
  issues: [],
  timings: null,
  plan: null,
  toast: null,
};

interface StudioContextValue {
  state: StudioAppState;
  dispatch: React.Dispatch<Action>;
  loadEpisode: (slug: string) => Promise<void>;
  saveScriptNow: (markdown?: string) => Promise<void>;
  notify: (message: string, tone?: 'info' | 'success' | 'warning' | 'error') => void;
}

const StudioContext = createContext<StudioContextValue | null>(null);

export const StudioProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [state, dispatch] = useReducer(reducer, INITIAL_STATE);
  const debounceRef = useRef<number | null>(null);
  const latestMarkdownRef = useRef(state.scriptMarkdown);
  const latestHashRef = useRef(state.scriptHash);
  const latestSlugRef = useRef(state.activeSlug);

  latestMarkdownRef.current = state.scriptMarkdown;
  latestHashRef.current = state.scriptHash;
  latestSlugRef.current = state.activeSlug;

  const notify = useCallback((message: string, tone: 'info' | 'success' | 'warning' | 'error' = 'info') => {
    dispatch({ type: 'SET_TOAST', toast: { message, tone } });
  }, []);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', state.theme === 'dark');
  }, [state.theme]);

  useEffect(() => {
    let alive = true;
    void fetch('/api/episodes')
      .then((r) => (r.ok ? r.json() : null))
      .then((data: { episodes?: EpisodeSummary[] } | null) => {
        if (!alive || !data?.episodes) return;
        dispatch({ type: 'SET_EPISODES', episodes: data.episodes });
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);

  const loadEpisode = useCallback(async (slug: string) => {
    dispatch({ type: 'SET_ACTIVE_SLUG', slug });
    try {
      const [scriptRes, stageRes, ttsRes] = await Promise.all([
        fetch(`/api/episodes/${encodeURIComponent(slug)}/script`),
        fetch(`/api/episodes/${encodeURIComponent(slug)}/stage`),
        fetch(`/api/episodes/${encodeURIComponent(slug)}/tts`),
      ]);
      if (scriptRes.ok) {
        const s = (await scriptRes.json()) as { markdown: string; hash: string };
        dispatch({ type: 'SET_SCRIPT', markdown: s.markdown, hash: s.hash });
        dispatch({ type: 'SET_SAVE_STATE', state: 'saved' });
      }
      if (stageRes.ok) {
        const st = (await stageRes.json()) as {
          lockedShots?: string[];
          outputFps?: 30 | 60;
          captionStyle?: CaptionStyleId;
        };
        dispatch({
          type: 'SET_STAGE_CONFIG',
          lockedShots: st.lockedShots ?? [],
          outputFps: st.outputFps,
          captionStyle: st.captionStyle,
        });
      }
      if (ttsRes.ok) {
        const t = (await ttsRes.json()) as { lines?: TtsAudioMap };
        dispatch({ type: 'SET_TTS_MAP', ttsMap: t.lines ?? {} });
      }
    } catch {
      dispatch({ type: 'SET_SAVE_STATE', state: 'error', error: 'Không thể tải dữ liệu tập từ server.' });
    }
  }, []);

  useEffect(() => {
    void loadEpisode(state.activeSlug);
  }, []);

  const saveScriptNow = useCallback(async (markdownOverride?: string) => {
    const slug = latestSlugRef.current;
    const markdown = markdownOverride ?? latestMarkdownRef.current;
    const baseHash = latestHashRef.current;
    if (!slug || !markdown) return;
    dispatch({ type: 'SET_SAVE_STATE', state: 'saving' });
    try {
      const res = await fetch(`/api/episodes/${encodeURIComponent(slug)}/script`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ markdown, baseHash: baseHash || undefined }),
      });
      if (res.status === 409) {
        dispatch({ type: 'SET_SAVE_STATE', state: 'conflict', error: 'File đã thay đổi ngoài ứng dụng (409).' });
        notify('File script.md đã bị thay đổi bên ngoài. Hãy tải lại tập.', 'warning');
        return;
      }
      if (!res.ok) {
        dispatch({ type: 'SET_SAVE_STATE', state: 'error', error: 'Lưu thất bại.' });
        return;
      }
      const data = (await res.json()) as { hash: string };
      latestHashRef.current = data.hash;
      dispatch({ type: 'SET_SCRIPT', markdown, hash: data.hash });
      dispatch({ type: 'SET_SAVE_STATE', state: 'saved' });
    } catch {
      dispatch({ type: 'SET_SAVE_STATE', state: 'error', error: 'Lỗi kết nối khi lưu.' });
    }
  }, [notify]);

  useEffect(() => {
    if (!state.scriptMarkdown || !state.scriptHash) return;
    if (debounceRef.current) window.clearTimeout(debounceRef.current);
    debounceRef.current = window.setTimeout(() => {
      void saveScriptNow(state.scriptMarkdown);
    }, 1200);
    return () => {
      if (debounceRef.current) window.clearTimeout(debounceRef.current);
    };
  }, [state.scriptMarkdown, state.scriptHash, saveScriptNow]);

  // Autosave stage.json whenever outputFps, captionStyle, or lockedShots change
  useEffect(() => {
    if (!state.activeSlug || !state.scriptHash) return;
    const timer = window.setTimeout(() => {
      void fetch(`/api/episodes/${encodeURIComponent(state.activeSlug)}/stage`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          version: 1,
          lockedShots: state.lockedShots,
          outputFps: state.outputFps,
          captionStyle: state.captionStyle,
        }),
      }).catch(() => {});
    }, 800);
    return () => window.clearTimeout(timer);
  }, [state.activeSlug, state.scriptHash, state.lockedShots, state.outputFps, state.captionStyle]);

  const value = useMemo<StudioContextValue>(
    () => ({ state, dispatch, loadEpisode, saveScriptNow, notify }),
    [state, loadEpisode, saveScriptNow, notify]
  );

  return <StudioContext.Provider value={value}>{children}</StudioContext.Provider>;
};

export function useStudio(): StudioContextValue {
  const ctx = useContext(StudioContext);
  if (!ctx) throw new Error('useStudio must be used inside StudioProvider');
  return ctx;
}
