import { LanguageCode } from '@repix/contracts';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { messages, type MessageKey } from './messages';

const STORAGE_KEY = 'repix_locale';

interface LocaleContextValue {
  locale: LanguageCode;
  dir: 'rtl' | 'ltr';
  setLocale: (locale: LanguageCode) => void;
  toggleLocale: () => void;
  t: (key: MessageKey) => string;
}

const LocaleContext = createContext<LocaleContextValue | null>(null);

function readStoredLocale(defaultLocale: LanguageCode): LanguageCode {
  try {
    const stored = window.localStorage.getItem(STORAGE_KEY);
    if (stored === LanguageCode.Arabic || stored === LanguageCode.English) {
      return stored;
    }
  } catch {
    // Ignore storage access errors in restricted browsing modes.
  }
  return defaultLocale;
}

/** True once the member has picked a language themselves; that choice beats workspace defaults. */
export function hasChosenLocale(): boolean {
  try {
    const stored = window.localStorage.getItem(STORAGE_KEY);
    return stored === LanguageCode.Arabic || stored === LanguageCode.English;
  } catch {
    return false;
  }
}

function rememberLocale(locale: LanguageCode): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, locale);
  } catch {
    // Ignore storage access errors.
  }
}

interface LocaleProviderProps {
  children: ReactNode;
  initialLocale?: LanguageCode;
}

export function LocaleProvider({
  children,
  initialLocale = LanguageCode.English,
}: LocaleProviderProps) {
  const [locale, setLocaleState] = useState<LanguageCode>(() => readStoredLocale(initialLocale));

  const dir: 'rtl' | 'ltr' = locale === LanguageCode.Arabic ? 'rtl' : 'ltr';

  useEffect(() => {
    document.documentElement.lang = locale;
    document.documentElement.dir = dir;
  }, [locale, dir]);

  const setLocale = useCallback((next: LanguageCode) => {
    setLocaleState(next);
  }, []);

  // Only an explicit switch is remembered; `setLocale` applies defaults without overriding a choice.
  const toggleLocale = useCallback(() => {
    setLocaleState((current) => {
      const next = current === LanguageCode.Arabic ? LanguageCode.English : LanguageCode.Arabic;
      rememberLocale(next);
      return next;
    });
  }, []);

  const t = useCallback((key: MessageKey): string => messages[locale][key], [locale]);

  const value = useMemo<LocaleContextValue>(
    () => ({ locale, dir, setLocale, toggleLocale, t }),
    [locale, dir, setLocale, toggleLocale, t],
  );

  return <LocaleContext.Provider value={value}>{children}</LocaleContext.Provider>;
}

export function useLocale(): LocaleContextValue {
  const context = useContext(LocaleContext);
  if (!context) {
    throw new Error('useLocale must be used inside LocaleProvider');
  }
  return context;
}
