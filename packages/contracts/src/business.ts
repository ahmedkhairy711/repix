/** Business profile, working hours, and onboarding contracts (`004-business-profile`). */
import type { LanguageCode } from './auth.js';

export const BusinessCategory = {
  ClinicMedical: 'clinic_medical',
  BeautySalon: 'beauty_salon',
  ApparelRetail: 'apparel_retail',
  RestaurantCafe: 'restaurant_cafe',
  EducationTraining: 'education_training',
  RealEstate: 'real_estate',
  Services: 'services',
  Other: 'other',
} as const;
export type BusinessCategory = (typeof BusinessCategory)[keyof typeof BusinessCategory];

export const WEEKDAYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'] as const;
export type Weekday = (typeof WEEKDAYS)[number];

export type TimeRange = {
  /** Wall-clock `HH:MM`. */
  open: string;
  /** Wall-clock `HH:MM`. A close at or before open ends on the following day. */
  close: string;
};

export type DayHours =
  { mode: 'closed' } | { mode: 'open24' } | { mode: 'ranges'; ranges: TimeRange[] };

export type WeeklyHours = Record<Weekday, DayHours>;

export interface BusinessProfileDto {
  workspaceId: string;
  displayName: string;
  category: BusinessCategory | null;
  categoryCustomLabel: string | null;
  description: string | null;
  defaultLanguage: LanguageCode;
  timezone: string;
  publicPhone: string | null;
  publicWhatsapp: string | null;
  businessEmail: string | null;
  website: string | null;
  governorateCity: string | null;
  streetAddress: string | null;
  mapLink: string | null;
  workingHours: WeeklyHours | null;
  version: number;
  hoursVersion: number;
  isComplete: boolean;
  lastUpdatedByName: string | null;
  lastUpdatedAt: string;
}

export interface UpdateBusinessProfileInput {
  expectedVersion: number;
  displayName: string;
  category: BusinessCategory;
  categoryCustomLabel?: string | null;
  description?: string | null;
  defaultLanguage: LanguageCode;
  timezone: string;
  publicPhone?: string | null;
  publicWhatsapp?: string | null;
  businessEmail?: string | null;
  website?: string | null;
  governorateCity?: string | null;
  streetAddress?: string | null;
  mapLink?: string | null;
}

export interface UpdateWorkingHoursInput {
  expectedHoursVersion: number;
  hours: WeeklyHours;
}

export const OnboardingStepKey = {
  Profile: 'profile',
  Hours: 'hours',
  Team: 'team',
  Channels: 'channels',
  Knowledge: 'knowledge',
} as const;
export type OnboardingStepKey = (typeof OnboardingStepKey)[keyof typeof OnboardingStepKey];

export type OnboardingStepStatus = 'done' | 'todo' | 'coming_soon';

export interface OnboardingStatusDto {
  steps: { key: OnboardingStepKey; status: OnboardingStepStatus }[];
  doneCount: number;
  availableCount: number;
  workingHours: WeeklyHours | null;
}

export interface WorkspaceOverviewAnalyticsDto {
  windowDays: 7 | 30;
  conversations: {
    openCount: number;
    pendingCount: number;
    closedCount: number;
    unreadConversationsCount: number;
    inboundMessagesWindow: number;
    aiRepliesWindow: number;
    agentRepliesWindow: number;
    aiPausedCount: number;
  };
  leads: {
    totalCount: number;
    newInWindowCount: number;
    qualifiedCount: number;
    wonCount: number;
  };
  channels: {
    connectedCount: number;
    whatsappCount: number;
    messengerCount: number;
    errorCount: number;
  };
  knowledge: {
    approvedCount: number;
    draftCount: number;
  };
  copilot: {
    connectedSystemsCount: number;
    enabledActionsCount: number;
    executionsWindow: number;
    completedExecutionsWindow: number;
    pendingApprovalsCount: number;
  };
}

/** Stable field error codes returned in `ApiErrorBody.details`; the web localizes them. */
export const BusinessFieldError = {
  DisplayNameLength: 'DISPLAY_NAME_LENGTH',
  CategoryRequired: 'CATEGORY_REQUIRED',
  CustomLabelRequired: 'CUSTOM_LABEL_REQUIRED',
  TextTooLong: 'TEXT_TOO_LONG',
  InvalidPhone: 'INVALID_PHONE',
  InvalidEmail: 'INVALID_EMAIL',
  InvalidWebsite: 'INVALID_WEBSITE',
  InvalidMapLink: 'INVALID_MAP_LINK',
  InvalidLanguage: 'INVALID_LANGUAGE',
  InvalidTimezone: 'INVALID_TIMEZONE',
  InvalidHours: 'INVALID_HOURS',
  RangeEqual: 'RANGE_EQUAL',
  RangeOverlap: 'RANGE_OVERLAP',
  NextDayOverlap: 'NEXT_DAY_OVERLAP',
} as const;
export type BusinessFieldError = (typeof BusinessFieldError)[keyof typeof BusinessFieldError];
