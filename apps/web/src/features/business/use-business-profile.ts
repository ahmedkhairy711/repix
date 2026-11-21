import { AuthErrorCode } from '@repix/contracts';
import type { BusinessProfileDto } from '@repix/contracts';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { useAuth } from '@/features/auth/auth-provider';
import { ApiClientError } from '@/lib/api-client';
import { haptic } from '@/lib/haptics';
import { useLocale } from '@/lib/i18n/locale-provider';
import { businessApi } from './business-api';
import {
  firstSectionWithError,
  toBusinessFormState,
  type BusinessFormState,
  type BusinessSection,
} from './business-profile-sections';
import { isProfileField, validateProfile, validateProfileField } from './profile-validation';

export function useBusinessProfile(workspaceId: string) {
  const { refreshSession } = useAuth();
  const { t } = useLocale();

  const [profile, setProfile] = useState<BusinessProfileDto | null>(null);
  const [form, setForm] = useState<BusinessFormState | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [conflict, setConflict] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({});
  const [section, setSection] = useState<BusinessSection>(() =>
    window.location.hash === '#hours' ? 'hours' : 'basics',
  );

  useEffect(() => {
    const controller = new AbortController();
    async function load(): Promise<void> {
      try {
        const loaded = await businessApi.getProfile(workspaceId, controller.signal);
        if (!controller.signal.aborted) {
          setProfile(loaded);
          setForm(toBusinessFormState(loaded));
        }
      } catch {
        if (!controller.signal.aborted) {
          setLoadError(true);
        }
      }
    }
    void load();
    return () => controller.abort();
  }, [workspaceId]);

  const handleInsufficientRole = useCallback(() => {
    setErrorMessage(t('insufficientRoleError'));
    void refreshSession();
  }, [refreshSession, t]);

  const checkField = useCallback(
    (name: string, targetForm?: BusinessFormState): void => {
      const activeForm = targetForm ?? form;
      if (!activeForm || !isProfileField(name)) {
        return;
      }
      const code = validateProfileField(name, activeForm);
      setFieldErrors((current) => {
        const { [name]: _previous, ...rest } = current;
        return code ? { ...rest, [name]: [code] } : rest;
      });
    },
    [form],
  );

  const setField = useCallback(
    <TKey extends keyof BusinessFormState>(key: TKey, value: BusinessFormState[TKey]): void => {
      if (!form) {
        return;
      }
      setSaved(false);
      const nextForm = { ...form, [key]: value };
      setForm(nextForm);
      if (fieldErrors[key] || key === 'category') {
        checkField(key, nextForm);
      }
    },
    [checkField, fieldErrors, form],
  );

  const handleSubmit = useCallback(
    async (event: FormEvent<HTMLFormElement>): Promise<void> => {
      event.preventDefault();
      if (!profile || !form) {
        return;
      }
      const problems = validateProfile(form);
      if (!form.category || Object.keys(problems).length > 0) {
        haptic('error');
        setFieldErrors(problems);
        setErrorMessage(t('errorFixFields'));
        setSection(firstSectionWithError(problems) ?? section);
        return;
      }

      setSaving(true);
      setSaved(false);
      setErrorMessage(null);
      setFieldErrors({});
      try {
        const updated = await businessApi.updateProfile(profile.workspaceId, {
          ...form,
          category: form.category,
          expectedVersion: profile.version,
        });
        haptic('success');
        setProfile(updated);
        setForm(toBusinessFormState(updated));
        setSaved(true);
        await refreshSession();
      } catch (error: unknown) {
        haptic('error');
        if (error instanceof ApiClientError) {
          if (error.code === AuthErrorCode.BusinessProfileVersionConflict) {
            setConflict(true);
            return;
          }
          if (error.code === AuthErrorCode.InsufficientRole) {
            handleInsufficientRole();
            return;
          }
          if (error.code === AuthErrorCode.ValidationError && error.details) {
            setFieldErrors(error.details);
            setErrorMessage(t('errorFixFields'));
            setSection(firstSectionWithError(error.details) ?? section);
            return;
          }
        }
        setErrorMessage(t('genericError'));
      } finally {
        setSaving(false);
      }
    },
    [form, handleInsufficientRole, profile, refreshSession, section, t],
  );

  return {
    profile,
    setProfile,
    form,
    loadError,
    saving,
    saved,
    conflict,
    setConflict,
    errorMessage,
    fieldErrors,
    section,
    setSection,
    handleInsufficientRole,
    checkField,
    setField,
    handleSubmit,
  };
}
