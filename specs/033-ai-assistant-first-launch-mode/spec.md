# Feature Specification: AI Assistant-First Launch Mode (033)

**Feature Branch**: `feat/ai-assistant-launch-mode` (033-ai-assistant-first-launch-mode)  
**Created**: 2026-11-21  
**Status**: In Progress

## Overview

Allow launching Repix initially as a focused **AI Assistant & Embedded Copilot** platform without exposing WhatsApp/Messenger Inbox, Leads, or Channel onboarding until enabled:

- Controlled cleanly via `VITE_ENABLE_MESSAGING_CHANNELS` (`'true'` by default for full workspace/tests; `'false'` on Vercel Production for the AI Assistant-only launch).
- Hides Inbox, Leads, and Channels from navigation, routes, onboarding checklist, overview analytics, and unread polling without deleting a single line of messaging code.
- Fixes route links in overview onboarding (`/app/settings/channels`) and analytics (`/app/copilot`, `/app/settings/channels`).
