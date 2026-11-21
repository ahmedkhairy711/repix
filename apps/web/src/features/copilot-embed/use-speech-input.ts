import { useCallback, useMemo, useRef, useState } from 'react';

interface SpeechRecognitionController {
  start: (lang: string, onTranscript: (text: string) => void, onDone: () => void) => void;
  stop: () => void;
}

function hasSpeechRecognitionSupport(): boolean {
  if (typeof window === 'undefined') {
    return false;
  }
  const rawCtor: unknown =
    Reflect.get(window, 'SpeechRecognition') ?? Reflect.get(window, 'webkitSpeechRecognition');
  return typeof rawCtor === 'function';
}

function extractTranscriptFromEvent(rawEvent: Event): string | null {
  const results: unknown = Reflect.get(rawEvent, 'results');
  if (!results || typeof results !== 'object') {
    return null;
  }
  const firstRow: unknown = Reflect.get(results, 0);
  const firstAlt: unknown =
    firstRow && typeof firstRow === 'object' ? Reflect.get(firstRow, 0) : null;
  const rawTranscript: unknown =
    firstAlt && typeof firstAlt === 'object' ? Reflect.get(firstAlt, 'transcript') : null;
  return typeof rawTranscript === 'string' && rawTranscript.trim().length > 0
    ? rawTranscript.trim()
    : null;
}

function createSpeechRecognitionController(): SpeechRecognitionController | null {
  if (typeof window === 'undefined') {
    return null;
  }
  const rawCtor: unknown =
    Reflect.get(window, 'SpeechRecognition') ?? Reflect.get(window, 'webkitSpeechRecognition');
  if (typeof rawCtor !== 'function') {
    return null;
  }
  try {
    const instance: unknown = Reflect.construct(rawCtor, []);
    if (!(instance instanceof EventTarget)) {
      return null;
    }
    const startFn: unknown = Reflect.get(instance, 'start');
    const stopFn: unknown = Reflect.get(instance, 'stop');
    if (typeof startFn !== 'function' || typeof stopFn !== 'function') {
      return null;
    }
    return {
      start: (lang, onTranscript, onDone) => {
        Reflect.set(instance, 'lang', lang);
        Reflect.set(instance, 'interimResults', false);
        Reflect.set(instance, 'maxAlternatives', 1);
        instance.addEventListener('result', (rawEvent: Event) => {
          const transcript = extractTranscriptFromEvent(rawEvent);
          if (transcript) {
            onTranscript(transcript);
          }
        });
        instance.addEventListener('error', onDone);
        instance.addEventListener('end', onDone);
        Reflect.apply(startFn, instance, []);
      },
      stop: () => {
        Reflect.apply(stopFn, instance, []);
      },
    };
  } catch {
    return null;
  }
}

export function useSpeechInput(
  locale: 'ar' | 'en',
  onTranscript: (text: string) => void,
): { voiceSupported: boolean; listening: boolean; toggleVoice: () => void } {
  const [listening, setListening] = useState(false);
  const speechRef = useRef<SpeechRecognitionController | null>(null);
  const voiceSupported = useMemo(() => hasSpeechRecognitionSupport(), []);

  const toggleVoice = useCallback((): void => {
    if (listening && speechRef.current) {
      speechRef.current.stop();
      speechRef.current = null;
      setListening(false);
      return;
    }
    const controller = createSpeechRecognitionController();
    if (!controller) {
      return;
    }
    try {
      speechRef.current = controller;
      setListening(true);
      controller.start(locale === 'en' ? 'en-US' : 'ar-EG', onTranscript, () => {
        speechRef.current = null;
        setListening(false);
      });
    } catch {
      speechRef.current = null;
      setListening(false);
    }
  }, [listening, locale, onTranscript]);

  return { voiceSupported, listening, toggleVoice };
}
