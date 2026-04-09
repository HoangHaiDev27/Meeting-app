---
stepsCompleted:
  - 1
  - 2
  - 3
  - 4
inputDocuments:
  - meeting-app/README.md
date: "2026-04-08"
---

# UX Design Specification idol-bmad

**Author:** Hoanghai
**Date:** 2026-04-08

---

<!-- UX design content will be appended sequentially through collaborative workflow steps -->

## Executive Summary

### Project Vision

**idol-bmad** includes a **Meeting App (MVP)**: a web application for authenticated users to create and join real-time rooms, with **LiveKit** powering video calls, **Socket.io** for live presence and room updates, and **Express + MongoDB** for accounts, rooms, and tokens. The product vision from available documentation is to deliver a **lightweight, developer-familiar stack** (Next.js + Express + MongoDB + LiveKit) that supports **collaborative sessions**—standard meetings and optional **interview-style flows** with AI-related hooks (e.g. vision/status endpoints) as the product evolves.

The UX vision should emphasize **clarity under load**: users join calls quickly, understand who is in the room, and recover gracefully when video is unavailable (e.g. LiveKit not configured).

### Target Users

| Segment | Needs (inferred) |
|--------|-------------------|
| **Remote workers / small teams** | Fast join, stable call UI, minimal friction (auth → dashboard → room → call). |
| **Developers / operators** | Predictable env configuration (LiveKit, MongoDB), clear errors (503 on token when LiveKit missing). |
| **Interview use cases** | Focused 1:1 flows, clear roles (host vs invitee), side context (AI, monitoring) without overwhelming the main call surface. |

Documentation does not define detailed personas; assumptions above should be validated with stakeholders.

### Key Design Challenges

1. **Real-time + video complexity** — Layout, performance, and accessibility must stay stable when participant lists and tracks update; avoid layout thrash and unnecessary React re-renders.
2. **Degraded modes** — When LiveKit is unavailable, the app should remain usable (room, socket, invites) with **clear messaging** and next steps—not a dead end.
3. **Security vs convenience (MVP)** — JWT in `localStorage` is noted as MVP-only; UX should still encourage safe habits and set expectations for production hardening.
4. **Multi-surface consistency** — Marketing/home, auth, dashboard, and fullscreen meeting shell should feel like one product (visual language, patterns for errors and loading).

### Design Opportunities

1. **Meeting shell** — A distraction-free **dark-first** video stage, **dynamic grid**, **active-speaker highlight**, and **floating controls** aligned with Zoom/Meet mental models—differentiated by clarity and lightweight implementation.
2. **Side panels** — Collapsible **chat** and **participants** (when implemented) with predictable keyboard and focus behavior—strong fit for teams and classes.
3. **Onboarding paths** — Short path from signup to “first successful call”; inline help for Atlas/LiveKit configuration reduces abandonment for technical users.

---

## Core User Experience

### Defining Experience

The **core loop** is: **authenticate → open dashboard → create or join a room → connect to LiveKit and participate in a live session**, with **Socket.io** keeping presence and room state in sync. The interaction that must work flawlessly is **joining the call** (get token, connect, see/hear participants, control mic/camera) in a **predictable, distraction-free meeting shell**. Secondary but important: **inviting others** and (where product supports it) **side workflows** such as interview or AI-assisted features without stealing focus from the call.

### Platform Strategy

- **Primary:** responsive **web** (Next.js), **desktop browser** first for full meetings; **mobile browser** supported with simplified layouts and touch-friendly controls.
- **Input:** **mouse/keyboard** primary; **touch** on small screens; shortcuts optional for power users.
- **Offline:** not a core requirement for real-time video; show **clear offline / reconnect** states instead.
- **Capabilities:** WebRTC via LiveKit (camera, mic, screen share when implemented); avoid heavy CPU UI on the main thread.

### Effortless Interactions

- **One-tap (or minimal-step) join** from dashboard once authenticated.
- **Obvious mute/camera** and consistent **leave** behavior.
- **Readable errors** when video is unavailable (e.g. 503 LiveKit) without losing room/chat context.
- **Stable layout** when participants join/leave (no jarring jumps).

### Critical Success Moments

- **First successful call** after signup (perceived reliability).
- **Screen share / presenter clarity** when that ships—must not confuse the grid.
- **Host actions** (end meeting, invites) feeling **safe and confirmable** to prevent mistakes.

### Experience Principles

1. **Clarity over chrome** — fewer persistent UI elements during the call; controls on demand.
2. **Predictable real-time behavior** — state changes (participants, tracks) reflected smoothly.
3. **Graceful degradation** — text and structure still work if video backend is misconfigured.
4. **One product, one language** — auth, dashboard, and meeting shell share patterns and tone.

---

## Desired Emotional Response

### Primary Emotional Goals

- **Calm confidence** — Users feel the product is under control during live calls (no chaos when people join, mute, or share).
- **Trust** — Clear feedback, honest errors (e.g. LiveKit unavailable), and predictable host actions build reliability.
- **Focus** — During a call, the interface fades to the background so attention stays on people and content.
- **Light belonging** — In group settings, users feel “in the room together”; in 1:1 interview flows, a **professional, respectful** tone—not cold, not playful.

### Emotional Journey Mapping

| Stage | Desired feeling | Notes |
|--------|------------------|--------|
| **First visit / signup** | Curious, reassured | Modern, uncluttered; no jargon wall. |
| **Dashboard / before call** | Efficient, oriented | Clear next step: create or join. |
| **In call (core)** | Present, focused | Dark, minimal chrome; controls feel familiar (Meet/Zoom-like). |
| **After call / leave** | Closure, clarity | Clear disconnect; optional subtle success (“You left the meeting”). |
| **Something goes wrong** | Supported, not blamed | Plain language, what happened + what to try; never shame the user. |
| **Return use** | Familiar, dependable | Same patterns, fast re-entry. |

### Micro-Emotions

- **Confidence over confusion** — Labels, states (muted, connecting, reconnecting) must be obvious.
- **Trust over skepticism** — Especially for permissions (mic/camera) and host-only actions (end for everyone).
- **Accomplishment over frustration** — First successful call is a small win; reduce retries and mystery failures.
- **Connection over isolation** — Seeing participants and presence (Socket) reduces “am I alone in this room?” anxiety.

### Design Implications

- **Calm confidence** → Stable grid, smooth transitions (respect `prefers-reduced-motion`), no unnecessary notifications during speech.
- **Trust** → Confirm destructive actions; show connection/token errors with next steps; consistent terminology (room, meeting, host).
- **Focus** → Fullscreen meeting shell, collapsible secondary UI, high contrast for controls on dark video.
- **Belonging** → Readable names/avatars, active-speaker signal without alarm; optional subtle sound/visual cues that are optional and accessible.

### Emotional Design Principles

1. **Never surprise with harm** — Destructive or irreversible actions need confirmation and clear consequences.
2. **Quiet when it matters** — During live conversation, UI stays quiet; errors are noticeable but not hysterical.
3. **Human after technical** — When something fails, speak to the user’s goal (“We couldn’t start video”) before the system detail (`503`).
4. **Inclusive tone** — Copy works for teams and classrooms; interview mode stays **neutral and professional**.

---
