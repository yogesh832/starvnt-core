import { GoogleGenAI, Type } from '@google/genai';
import { extractReplyChunk } from '../../common/streamUtils.js';

const TIMEOUT_MS = Number(process.env.LLM_TIMEOUT_MS || 20000);
const ATTEMPTS = Number(process.env.LLM_ATTEMPTS || 1);

const str = { type: Type.STRING, nullable: true };
const num = { type: Type.NUMBER, nullable: true };

const RESPONSE_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    reply: { type: Type.STRING },
    showVendorCards: { type: Type.BOOLEAN, nullable: true },
    extracted: {
      type: Type.OBJECT,
      nullable: true,
      properties: {
        eventType: str,
        date: str,
        guestCount: num,
        budget: num,
        city: str,
        venueName: str,
        area: str,
        state: str,
        country: str,
        pincode: str,
        address: str,
        landmark: str,
        budgetMin: num,
        budgetMax: num,
        serviceLocations: {
          type: Type.ARRAY,
          nullable: true,
          items: {
            type: Type.OBJECT,
            properties: { category: str, place: str, pickup: str, drop: str, atEventVenue: { type: Type.BOOLEAN, nullable: true } },
          },
        },
        photographyStyle: str,
        cateringCuisine: { type: Type.ARRAY, items: { type: Type.STRING }, nullable: true },
        decorTheme: str,
        newEventType: str,
        newEventDate: str,
        newEventGuestCount: num,
        newEventBudget: num,
        newEventCity: str,
        providedCategory: str,
        providedValue: str,
        needsHelpCategory: str,
        tentativeCategory: str,
        neededCategories: { type: Type.ARRAY, items: { type: Type.STRING }, nullable: true },
      },
    },
  },
  required: ['reply'],
};

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function modelCandidates(primary, fallback) {
  const configured = String(process.env.AURA_MODEL_FALLBACKS || process.env.GEMINI_FALLBACK_MODELS || '')
    .split(',')
    .map((m) => m.trim())
    .filter(Boolean);
  return [...new Set([primary, ...configured, fallback].filter(Boolean))];
}

function timeoutError() {
  const err = new Error(`LLM request timed out after ${TIMEOUT_MS}ms`);
  err.code = 'LLM_TIMEOUT';
  return err;
}

function isRetryable(err) {
  const status = err?.status ?? err?.code;
  if (status === 400 || status === 401 || status === 403 || status === 404) return false;
  return true;
}

export function createGeminiAdapter() {
  const apiKey = process.env.GEMINI_API_KEY;
  const defaultModel = process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite';
  const defaultThinking = process.env.GEMINI_THINKING_LEVEL || 'minimal';

  if (!apiKey) {
    return {
      async chat() {
        throw Object.assign(new Error('GEMINI_API_KEY is not set'), { code: 'LLM_NOT_CONFIGURED' });
      },
    };
  }
  const ai = new GoogleGenAI({ apiKey });

  return {
    async chat({ systemPrompt, history = [], message, model, thinkingLevel, onChunk, onStatus }) {
      const selectedModel = model || defaultModel;
      const selectedThinking = thinkingLevel || defaultThinking;

      const contents = [
        ...history.map((m) => ({ role: m.role === 'model' ? 'model' : 'user', parts: [{ text: m.content }] })),
        { role: 'user', parts: [{ text: message }] },
      ];

      const genConfig = {
        systemInstruction: systemPrompt,
        temperature: 0.3,
        responseMimeType: 'application/json',
        responseSchema: RESPONSE_SCHEMA,
        thinkingConfig: {
          thinkingLevel: selectedThinking,
        },
      };

      let lastErr;
      // One budget for the entire turn, not a fresh timeout for each model.
      // Otherwise fallback attempts can outlive the browser's request deadline.
      const turnDeadline = Date.now() + TIMEOUT_MS;
      const models = modelCandidates(selectedModel, defaultModel);
      for (const candidateModel of models) {
        const candidateThinking = candidateModel === selectedModel ? selectedThinking : defaultThinking;
        for (let attempt = 1; attempt <= ATTEMPTS; attempt += 1) {
        const remainingMs = turnDeadline - Date.now();
        if (remainingMs <= 0) throw lastErr || timeoutError();
        const controller = new AbortController();
        let timer;
        try {
          const requestPromise = (async () => {
            if (typeof onChunk === 'function') {
              if (typeof onStatus === 'function') onStatus('generating');
              const streamRes = await ai.models.generateContentStream({
                model: candidateModel,
                contents,
                config: { ...genConfig, thinkingConfig: { thinkingLevel: candidateThinking }, abortSignal: controller.signal },
              });

              let fullText = '';
              let lastStreamedLength = 0;

              for await (const chunk of streamRes) {
                const textChunk = chunk?.text || '';
                fullText += textChunk;

                const { chunk: incrementalText, newLength } = extractReplyChunk(fullText, lastStreamedLength);
                if (incrementalText) {
                  lastStreamedLength = newLength;
                  onChunk(incrementalText);
                }
              }

              let parsed = {};
              try {
                parsed = JSON.parse(fullText || '{}');
              } catch {
                const replyMatch = fullText.match(/"reply"\s*:\s*"((?:[^"\\]|\\.)*)"?/s);
                parsed = { reply: replyMatch ? replyMatch[1] : fullText, extracted: {} };
              }

              return {
                text: String(parsed.reply || '').trim(),
                extracted: parsed.extracted || {},
                showVendorCards: typeof parsed.showVendorCards === 'boolean' ? parsed.showVendorCards : null,
                model: candidateModel,
                thinkingLevel: candidateThinking,
              };
            }

            const res = await ai.models.generateContent({
              model: candidateModel,
              contents,
              config: { ...genConfig, thinkingConfig: { thinkingLevel: candidateThinking }, abortSignal: controller.signal },
            });
            const parsed = JSON.parse(res.text || '{}');
            return {
              text: String(parsed.reply || '').trim(),
              extracted: parsed.extracted || {},
              showVendorCards: typeof parsed.showVendorCards === 'boolean' ? parsed.showVendorCards : null,
              model: candidateModel,
              thinkingLevel: candidateThinking,
            };
          })();

          const deadline = new Promise((_, reject) => {
            timer = setTimeout(() => {
              controller.abort();
              reject(timeoutError());
            }, remainingMs);
          });
          return await Promise.race([requestPromise, deadline]);
        } catch (err) {
          lastErr = err;
          console.warn(`[aura] Gemini attempt ${attempt} (${candidateModel}) failed:`, err?.message || err);
          if (!isRetryable(err) || attempt === ATTEMPTS) break;
          const retryDelay = 500 * 2 ** (attempt - 1);
          if (Date.now() + retryDelay >= turnDeadline) break;
          await sleep(retryDelay);
        } finally {
          if (timer) clearTimeout(timer);
        }
        }
        if (!isRetryable(lastErr)) break;
      }
      throw lastErr;
    },
  };
}
