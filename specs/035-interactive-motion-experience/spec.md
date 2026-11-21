# Feature Specification: 035 — Interactive Motion Experience & AI Pipeline Visuals

## Problem Statement

Repix's AI-first dashboard, login brand panel, loading screen, and chat experience are clean and functional, but static surfaces (loading copy, login background, overview diagram, and AI thinking indicator) can feel much more alive, modern, and memorable for B2B evaluators.

## Requirements

1. **`FlipFadeText` Motion Primitive (`apps/web/src/components/ui/flip-fade-text.tsx`):**
   - 3D `rotateX` + blur staggered cycling text inspired by modern AI motion libraries.
   - **Arabic-safe rendering:** Automatically preserves Arabic cursive ligatures by animating Arabic strings per word rather than splitting Arabic characters, while animating Latin text per character.
   - Respects `prefers-reduced-motion`.
   - Integrated into `SessionBootstrapScreen`, `/login` brand panel capability ticker, and `/app/assistant` live AI thinking indicator.
2. **Interactive `WaveGridCanvas` (`apps/web/src/components/ui/wave-grid-canvas.tsx`):**
   - Lightweight, zero-dependency Canvas 2D interactive ripple grid responding to pointer movement (with gentle ambient ripples when idle) layered subtly inside `/login`'s dark navy brand panel.
   - Pauses automatically when hidden or under `prefers-reduced-motion`.
3. **Live `AgentPipelineCard` (`apps/web/src/components/ui/agent-pipeline-card.tsx`):**
   - Interactive animated SVG node pipeline showing Repix's real AI flow (`Request → Router → Repix AI ⇄ Knowledge Base & CRM Actions / Approvals`) with 3D beveled icon nodes, dotted grid backdrop, glowing path pulses, and hover/click inspection.
   - Displayed on `/app` Overview hero when `MESSAGING_CHANNELS_ENABLED === false` (replacing WhatsApp/Messenger flow illustration).
4. **Hatched Spring-Lift KPI Cards (`workspace-analytics-grid.tsx`):**
   - Diagonal hatched underlay with tactile spring lift on hover, live pulse indicator, and scanning light beam across the Knowledge Readiness bar.
5. **Zero Heavy Dependencies:** Implement with pure CSS 3D, SVG, and lightweight Canvas 2D so initial gzip bundle remains fast (~105 kB) with zero `three.js` / `gsap` bloat.
