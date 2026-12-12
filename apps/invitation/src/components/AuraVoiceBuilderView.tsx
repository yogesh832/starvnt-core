import { appPath } from '../lib/appPath';
import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Eye,
  Mic,
  MicOff,
  Send,
  Sparkles,
  Square,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { apiRequest, type EventCategoryDef, type EventThemeDef, type LocaleDef } from '../lib/api';
import {
  createEmptyLocalDraft,
  loadActiveLocalDraft,
  saveLocalDraft,
  type LocalInvitationDraft,
} from '../lib/localDraftStore';

interface AuraVoiceBuilderViewProps {
  token: string | null;
  onOpenWizard: (step?: number) => void;
}

interface ChatTurn {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  question?: string;
}

interface SpeechRecognitionInstance {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult: ((ev: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: ((ev: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

const VOICE_LOCALES = [
  { code: 'en-IN', label: 'English (India)' },
  { code: 'bn-IN', label: 'বাংলা (Bengali)' },
  { code: 'hi-IN', label: 'हिन्दी (Hindi)' },
  { code: 'ta-IN', label: 'தமிழ் (Tamil)' },
  { code: 'te-IN', label: 'తెలుగు (Telugu)' },
  { code: 'mr-IN', label: 'मराठी (Marathi)' },
  { code: 'en-US', label: 'English (Global)' },
];

const QUICK_PROMPTS = [
  'Create a birthday invitation for my daughter',
  'Make the design royal',
  'Change language to Bengali',
  'Add reception at 7 PM',
  'Show preview',
];

export const AuraVoiceBuilderView: React.FC<AuraVoiceBuilderViewProps> = ({ token, onOpenWizard }) => {
  const [draft, setDraft] = useState<LocalInvitationDraft>(() => createEmptyLocalDraft());
  const [categories, setCategories] = useState<EventCategoryDef[]>([]);
  const [themes, setThemes] = useState<EventThemeDef[]>([]);
  const [locales, setLocales] = useState<LocaleDef[]>([]);
  const [aiConfigured, setAiConfigured] = useState<boolean | null>(null);

  const [messages, setMessages] = useState<ChatTurn[]>([
    {
      id: 'welcome',
      role: 'assistant',
      text: 'Hi, I am Aura+. Tell me about your event in your own words — by typing or speaking — and I will organize your invitation one step at a time without inventing any missing details.',
      question: 'What kind of event are you celebrating, and who is it for?',
    },
  ]);

  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Hybrid Voice State
  const [voiceLocale, setVoiceLocale] = useState('en-IN');
  const [isListening, setIsListening] = useState(false);
  const [isRecordingAudio, setIsRecordingAudio] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);
  const [transcribing, setTranscribing] = useState(false);
  const [voiceReplyEnabled, setVoiceReplyEnabled] = useState(false);

  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | null>(null);
  const endRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    let active = true;
    loadActiveLocalDraft().then((existing) => {
      if (active && existing) setDraft(existing);
    });
    apiRequest<{
      categories: EventCategoryDef[];
      themes: EventThemeDef[];
      locales: LocaleDef[];
      ai: { geminiConfigured: boolean };
    }>('/api/v1/templates').then((res) => {
      if (!active || !res.ok || !res.data) return;
      setCategories(res.data.categories);
      setThemes(res.data.themes);
      setLocales(res.data.locales);
      setAiConfigured(res.data.ai.geminiConfigured);
    });
    return () => {
      active = false;
      if (timerRef.current) window.clearInterval(timerRef.current);
      try {
        recognitionRef.current?.stop();
      } catch {
        // ignore
      }
    };
  }, []);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, sending]);

  const speakOptionalReply = async (text: string) => {
    if (!voiceReplyEnabled || !text.trim()) return;
    // Try browser speech synthesis first for instant zero-latency reply; never autoplay unless toggled on
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
        const utter = new SpeechSynthesisUtterance(text.slice(0, 260));
        utter.lang = voiceLocale;
        window.speechSynthesis.speak(utter);
        return;
      } catch {
        // fall through to optional server TTS
      }
    }
    const res = await apiRequest<{ audioBase64: string; mimeType: string }>('/api/v1/aura/speak', {
      method: 'POST',
      token,
      body: { text: text.slice(0, 320) },
    });
    if (res.ok && res.data?.audioBase64) {
      const audio = new Audio(`data:${res.data.mimeType};base64,${res.data.audioBase64}`);
      audio.play().catch(() => {});
    }
  };

  const applyDraftPatch = async (
    patch: {
      categoryKey?: string;
      titleEn?: string;
      subtitleEn?: string;
      descriptionEn?: string;
      welcomeMessageEn?: string;
      hostNameEn?: string;
      startIso?: string;
      venueName?: string;
      venueAddress?: string;
      themeKey?: string;
      defaultLocale?: string;
      addLocale?: string;
      removeMusic?: boolean;
      categoryData?: Record<string, string>;
      addScheduleItem?: { titleEn: string; startIso?: string; venueName?: string; dressCodeEn?: string };
    },
    commandAction: string
  ) => {
    setDraft((prev) => {
      const nextLocales = new Set(prev.enabledLocales.length > 0 ? prev.enabledLocales : ['en']);
      if (patch.addLocale) nextLocales.add(patch.addLocale);
      if (patch.defaultLocale) nextLocales.add(patch.defaultLocale);

      const nextSchedule = [...prev.scheduleItems];
      if (patch.addScheduleItem?.titleEn) {
        nextSchedule.push({
          id: `s_${Date.now().toString(36)}`,
          titleEn: patch.addScheduleItem.titleEn,
          descriptionEn: '',
          startUtc: patch.addScheduleItem.startIso || null,
          endUtc: null,
          venueName: patch.addScheduleItem.venueName || prev.venueName,
          dressCodeEn: patch.addScheduleItem.dressCodeEn || '',
        });
      }

      const updated: LocalInvitationDraft = {
        ...prev,
        categoryKey: patch.categoryKey || prev.categoryKey,
        titleEn: patch.titleEn || prev.titleEn,
        subtitleEn: patch.subtitleEn || prev.subtitleEn,
        descriptionEn: patch.descriptionEn || prev.descriptionEn,
        welcomeMessageEn: patch.welcomeMessageEn || prev.welcomeMessageEn,
        hostNameEn: patch.hostNameEn || prev.hostNameEn,
        startUtc: patch.startIso || prev.startUtc,
        venueName: patch.venueName || prev.venueName,
        venueAddress: patch.venueAddress || prev.venueAddress,
        themeKey: patch.themeKey || prev.themeKey,
        defaultLocale: patch.defaultLocale || prev.defaultLocale,
        enabledLocales: Array.from(nextLocales),
        categoryData: patch.categoryData ? { ...prev.categoryData, ...patch.categoryData } : prev.categoryData,
        scheduleItems: nextSchedule,
        step: Math.max(prev.step, 2),
      };
      saveLocalDraft(updated).catch(() => {});
      return updated;
    });

    if (commandAction === 'OPEN_PREVIEW') {
      setTimeout(() => onOpenWizard(6), 350);
    }
  };

  const handleSend = async (overrideText?: string) => {
    const text = (overrideText ?? input).trim();
    if (!text || sending) return;
    setError(null);
    setInput('');

    const userTurn: ChatTurn = { id: `u_${Date.now()}`, role: 'user', text };
    const nextHistory = [...messages, userTurn];
    setMessages(nextHistory);
    setSending(true);

    try {
      const res = await apiRequest<{
        assistantReply: string;
        nextQuestion: string;
        draftPatch: Record<string, unknown>;
        commandAction: string;
        missingFields: string[];
        readyToPreview: boolean;
      }>('/api/v1/aura/chat', {
        method: 'POST',
        token,
        body: {
          message: text,
          history: nextHistory.slice(-8).map((m) => ({ role: m.role, text: m.text })),
          currentDraft: {
            categoryKey: draft.categoryKey,
            titleEn: draft.titleEn,
            hostNameEn: draft.hostNameEn,
            startUtc: draft.startUtc,
            venueName: draft.venueName,
            venueAddress: draft.venueAddress,
            themeKey: draft.themeKey,
            defaultLocale: draft.defaultLocale,
            enabledLocales: draft.enabledLocales,
            scheduleCount: draft.scheduleItems.length,
          },
        },
      });

      if (!res.ok || !res.data) {
        setError(res.error?.message || 'Aura+ could not reply right now. You can continue using the Step-by-Step Builder.');
        return;
      }

      const d = res.data;
      await applyDraftPatch(d.draftPatch as Parameters<typeof applyDraftPatch>[0], d.commandAction);
      const replyTurn: ChatTurn = {
        id: `a_${Date.now()}`,
        role: 'assistant',
        text: d.assistantReply,
        question: d.nextQuestion || undefined,
      };
      setMessages((prev) => [...prev, replyTurn]);
      speakOptionalReply([d.assistantReply, d.nextQuestion].filter(Boolean).join(' '));
    } finally {
      setSending(false);
    }
  };

  // Hybrid Voice Mode 1: Fast Browser SpeechRecognition
  const startBrowserSpeech = () => {
    setError(null);
    const w = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionInstance;
      webkitSpeechRecognition?: new () => SpeechRecognitionInstance;
    };
    const SpeechRec = w.SpeechRecognition || w.webkitSpeechRecognition;
    if (!SpeechRec) {
      // Automatically fall back to MediaRecorder + Gemini server transcription
      startServerAudioRecording();
      return;
    }

    try {
      const rec = new SpeechRec();
      rec.lang = voiceLocale;
      rec.interimResults = true;
      rec.continuous = false;
      recognitionRef.current = rec;
      setIsListening(true);

      rec.onresult = (ev) => {
        const parts: string[] = [];
        for (let i = 0; i < ev.results.length; i++) {
          parts.push(ev.results[i][0]?.transcript || '');
        }
        setInput(parts.join(' ').trim());
      };
      rec.onerror = (ev) => {
        setIsListening(false);
        if (ev.error === 'not-allowed') {
          setError('Microphone permission was denied. Allow microphone access in your browser or type your details below.');
        } else {
          // Offer fallback server recording
          setError('Browser dictation paused. Tap "Record Audio" for multilingual Gemini transcription or type below.');
        }
      };
      rec.onend = () => {
        setIsListening(false);
      };
      rec.start();
    } catch {
      setIsListening(false);
      startServerAudioRecording();
    }
  };

  const stopBrowserSpeech = () => {
    try {
      recognitionRef.current?.stop();
    } catch {
      // ignore
    }
    setIsListening(false);
  };

  // Hybrid Voice Mode 2: Bounded MediaRecorder -> POST /api/v1/aura/transcribe (gemini-3.5-transcribe)
  const startServerAudioRecording = async () => {
    setError(null);
    if (!navigator.mediaDevices?.getUserMedia) {
      setError('This browser does not support audio recording. Please type your event details below.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mimeType = MediaRecorder.isTypeSupported('audio/webm') ? 'audio/webm' : 'audio/mp4';
      const mr = new MediaRecorder(stream, { mimeType });
      audioChunksRef.current = [];
      mediaRecorderRef.current = mr;

      mr.ondataavailable = (ev) => {
        if (ev.data.size > 0) audioChunksRef.current.push(ev.data);
      };

      mr.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        if (timerRef.current) {
          window.clearInterval(timerRef.current);
          timerRef.current = null;
        }
        setIsRecordingAudio(false);
        const blob = new Blob(audioChunksRef.current, { type: mimeType });
        if (blob.size < 400) return;

        setTranscribing(true);
        try {
          const fd = new FormData();
          fd.append('audio', new File([blob], 'voice-input.webm', { type: mimeType }));
          fd.append('locale', voiceLocale.split('-')[0]);
          const headers: Record<string, string> = { 'X-Requested-With': 'XMLHttpRequest' };
          if (token) headers.Authorization = `Bearer ${token}`;
          const resp = await fetch(appPath('/api/v1/aura/transcribe'), {
            method: 'POST',
            headers,
            credentials: 'include',
            body: fd,
          });
          const json = await resp.json();
          if (resp.ok && json.ok && json.data?.transcript) {
            setInput((prev) => (prev ? `${prev} ${json.data.transcript}` : json.data.transcript));
          } else {
            setError(json.error?.message || 'Could not transcribe voice note. Please try again or type below.');
          }
        } catch {
          setError('Network error while transcribing audio. Please try again.');
        } finally {
          setTranscribing(false);
        }
      };

      mr.start();
      setIsRecordingAudio(true);
      setRecordSeconds(0);
      timerRef.current = window.setInterval(() => {
        setRecordSeconds((s) => {
          if (s >= 44) {
            mr.stop();
            return 45;
          }
          return s + 1;
        });
      }, 1000);
    } catch {
      setError('Could not access your microphone. Please check browser permissions or type below.');
    }
  };

  const stopServerAudioRecording = () => {
    try {
      mediaRecorderRef.current?.stop();
    } catch {
      setIsRecordingAudio(false);
    }
  };

  const currentCat = categories.find((c) => c.key === draft.categoryKey);
  const currentTheme = themes.find((t) => t.key === draft.themeKey);
  const currentLocale = locales.find((l) => l.code === draft.defaultLocale);

  return (
    <div className="min-h-screen bg-[#FAF6EE] text-[#181512]">
      <div className="max-w-5xl mx-auto px-4 sm:px-6 py-8 sm:py-10">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-[#E6DCCB]">
          <div>
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.2em] text-[#8E6F2B]">
              <Sparkles className="w-3.5 h-3.5" />
              <span>Aura+ AI Quick Create</span>
            </div>
            <h1 className="font-display text-3xl sm:text-4xl font-semibold text-[#181512] mt-1">
              Talk or Type Your Invitation
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setVoiceReplyEnabled((v) => !v)}
              className={`min-h-[40px] px-3.5 py-2 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer ${
                voiceReplyEnabled
                  ? 'bg-[#0A0A0F] text-[#FAF6EE] border-[#0A0A0F]'
                  : 'bg-white border-[#DED3BF] text-[#4E463E]'
              }`}
            >
              {voiceReplyEnabled ? <Volume2 className="w-3.5 h-3.5 text-[#C6A64F]" /> : <VolumeX className="w-3.5 h-3.5" />}
              <span>Voice Replies: {voiceReplyEnabled ? 'On' : 'Off'}</span>
            </button>

            <button
              type="button"
              onClick={() => onOpenWizard(6)}
              className="min-h-[40px] px-4 py-2 rounded-xl bg-[#0A0A0F] text-[#FAF6EE] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Eye className="w-3.5 h-3.5 text-[#C6A64F]" />
              <span>Preview & Edit</span>
            </button>
          </div>
        </div>

        {/* Honest AI Unavailable Notice if GEMINI_API_KEY is missing */}
        {aiConfigured === false && (
          <div className="mt-5 rounded-xl border border-[#E5B887] bg-[#FFF8EE] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-2.5 text-sm text-[#7A4B16]">
              <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5" />
              <div>
                <strong>Aura+ AI is waiting for GEMINI_API_KEY in server secrets.</strong> You can still create and publish your full invitation right now using our simple 7-step builder.
              </div>
            </div>
            <button
              type="button"
              onClick={() => onOpenWizard(1)}
              className="min-h-[40px] px-4 py-2 rounded-lg bg-[#0A0A0F] text-[#FAF6EE] text-xs font-semibold shrink-0 cursor-pointer"
            >
              Open Step-by-Step Builder
            </button>
          </div>
        )}

        <div className="mt-6 grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Conversation & Voice Panel */}
          <div className="lg:col-span-8 flex flex-col rounded-2xl border border-[#E6DCCB] bg-white overflow-hidden">
            {/* Messages */}
            <div className="p-4 sm:p-6 space-y-4 min-h-[360px] max-h-[500px] overflow-y-auto bg-[#FCF9F3]">
              {messages.map((m) => (
                <div key={m.id} className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                  <div
                    className={`max-w-[85%] rounded-2xl px-4 py-3 text-sm leading-relaxed ${
                      m.role === 'user'
                        ? 'bg-[#0A0A0F] text-[#FAF6EE]'
                        : 'bg-white border border-[#E6DCCB] text-[#181512]'
                    }`}
                  >
                    <p>{m.text}</p>
                    {m.question && (
                      <p className="mt-2 pt-2 border-t border-[#EFE7D8] font-semibold text-[#7A5B1A]">
                        {m.question}
                      </p>
                    )}
                  </div>
                </div>
              ))}
              {sending && (
                <div className="flex justify-start">
                  <div className="rounded-2xl px-4 py-3 text-xs text-[#6B6258] bg-white border border-[#E6DCCB]">
                    Aura+ is organizing your details...
                  </div>
                </div>
              )}
              <div ref={endRef} />
            </div>

            {/* Quick Voice/Text Command Chips */}
            <div className="px-4 py-2.5 border-t border-[#EFE7D8] bg-white flex flex-wrap gap-1.5">
              {QUICK_PROMPTS.map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => handleSend(q)}
                  className="text-xs px-3 py-1.5 rounded-lg bg-[#FAF6EE] border border-[#E6DCCB] text-[#4E463E] hover:border-[#8E6F2B] transition cursor-pointer"
                >
                  {q}
                </button>
              ))}
            </div>

            {/* Voice & Editable Transcript Input Bar */}
            <div className="p-4 border-t border-[#E6DCCB] bg-white space-y-3">
              {error && (
                <div className="text-xs text-[#9B2C2C] bg-[#FDF2F2] border border-[#F5C6CB] rounded-lg px-3 py-2">
                  {error}
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2">
                  <label htmlFor="voice-lang" className="text-[#6B6258] font-medium">
                    Spoken language:
                  </label>
                  <select
                    id="voice-lang"
                    value={voiceLocale}
                    onChange={(e) => setVoiceLocale(e.target.value)}
                    className="rounded-lg border border-[#DED3BF] bg-[#FAF6EE] px-2.5 py-1 text-xs font-medium text-[#181512]"
                  >
                    {VOICE_LOCALES.map((vl) => (
                      <option key={vl.code} value={vl.code}>
                        {vl.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex items-center gap-2">
                  {!isRecordingAudio ? (
                    <button
                      type="button"
                      onClick={isListening ? stopBrowserSpeech : startBrowserSpeech}
                      className={`min-h-[38px] px-3 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer ${
                        isListening
                          ? 'bg-[#B91C1C] text-white'
                          : 'bg-[#FAF6EE] border border-[#D8CCB7] text-[#181512] hover:border-[#8E6F2B]'
                      }`}
                    >
                      {isListening ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5 text-[#8E6F2B]" />}
                      <span>{isListening ? 'Stop Dictation' : 'Speak (Live)'}</span>
                    </button>
                  ) : null}

                  <button
                    type="button"
                    disabled={transcribing}
                    onClick={isRecordingAudio ? stopServerAudioRecording : startServerAudioRecording}
                    className={`min-h-[38px] px-3 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer ${
                      isRecordingAudio
                        ? 'bg-[#B91C1C] text-white'
                        : 'bg-[#FAF6EE] border border-[#D8CCB7] text-[#181512] hover:border-[#8E6F2B]'
                    }`}
                  >
                    {isRecordingAudio ? (
                      <>
                        <Square className="w-3.5 h-3.5" />
                        <span>Stop ({recordSeconds}s / 45s)</span>
                      </>
                    ) : (
                      <>
                        <Mic className="w-3.5 h-3.5 text-[#8E6F2B]" />
                        <span>{transcribing ? 'Transcribing...' : 'Record Voice Note'}</span>
                      </>
                    )}
                  </button>
                </div>
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  handleSend();
                }}
                className="flex items-end gap-2"
              >
                <textarea
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault();
                      handleSend();
                    }
                  }}
                  rows={2}
                  placeholder="Type or review your spoken transcript before sending (e.g. 'My sister Ananya's wedding is on Dec 18 at Taj Bengal Kolkata at 7 PM')..."
                  className="flex-1 rounded-xl border border-[#DED3BF] bg-[#FAF6EE] px-3.5 py-2.5 text-sm text-[#181512] focus:outline-none focus:border-[#8E6F2B] resize-none"
                />
                <button
                  type="submit"
                  disabled={sending || !input.trim()}
                  className="min-h-[48px] px-5 rounded-xl bg-[#0A0A0F] text-[#FAF6EE] font-semibold text-sm hover:bg-[#23222E] transition inline-flex items-center gap-1.5 disabled:opacity-40 cursor-pointer"
                >
                  <Send className="w-4 h-4 text-[#C6A64F]" />
                  <span>Send</span>
                </button>
              </form>
            </div>
          </div>

          {/* Live Organized Draft Summary Sidebar */}
          <aside className="lg:col-span-4 rounded-2xl border border-[#E6DCCB] bg-white p-5 flex flex-col justify-between gap-5">
            <div>
              <div className="text-xs font-semibold uppercase tracking-wider text-[#8E6F2B]">
                Live Invitation Draft
              </div>
              <h2 className="font-display text-2xl font-semibold text-[#181512] mt-1">
                {draft.titleEn.trim() || 'Ready for your details'}
              </h2>
              <p className="text-xs text-[#6B6258] mt-1">
                Autosaved on this device · Never auto-published without your approval.
              </p>

              <dl className="mt-5 space-y-3 text-sm border-t border-[#EFE7D8] pt-4">
                <div>
                  <dt className="text-xs text-[#7A6F62]">Event Type</dt>
                  <dd className="font-medium text-[#181512]">{currentCat?.label || draft.categoryKey}</dd>
                </div>
                <div>
                  <dt className="text-xs text-[#7A6F62]">Date & Time</dt>
                  <dd className="font-medium text-[#181512]">
                    {draft.startUtc ? new Date(draft.startUtc).toLocaleString() : 'Not set yet'}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-[#7A6F62]">Venue</dt>
                  <dd className="font-medium text-[#181512]">
                    {draft.venueName || (draft.isVirtual ? 'Online Event' : 'Not set yet')}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-[#7A6F62]">Language</dt>
                  <dd className="font-medium text-[#181512]">
                    {currentLocale ? `${currentLocale.nameEn} (${currentLocale.nativeName})` : draft.defaultLocale}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-[#7A6F62]">Design Style</dt>
                  <dd className="font-medium text-[#181512]">{currentTheme?.name || draft.themeKey}</dd>
                </div>
                {draft.scheduleItems.length > 0 && (
                  <div>
                    <dt className="text-xs text-[#7A6F62]">Schedule Items</dt>
                    <dd className="font-medium text-[#181512]">{draft.scheduleItems.length} added</dd>
                  </div>
                )}
              </dl>
            </div>

            <div className="space-y-2.5 pt-4 border-t border-[#EFE7D8]">
              <button
                type="button"
                onClick={() => onOpenWizard(6)}
                className="w-full min-h-[46px] px-4 py-2.5 rounded-xl bg-[#C6A64F] text-[#0A0A0F] font-semibold text-sm hover:bg-[#B8963E] transition flex items-center justify-center gap-2 cursor-pointer"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>Review Preview & Publish</span>
              </button>
              <button
                type="button"
                onClick={() => onOpenWizard(2)}
                className="w-full min-h-[44px] px-4 py-2 rounded-xl border border-[#DED3BF] text-[#2B251F] font-semibold text-sm hover:border-[#8E6F2B] transition flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <span>Edit Details Step-by-Step</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </aside>
        </div>
      </div>
    </div>
  );
};
