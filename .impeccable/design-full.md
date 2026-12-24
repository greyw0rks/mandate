---
name: MANDATE
description: Botanical Glass design system for programmable payment authorizations
colors:
  forest: "#10291b"
  pine: "#203d2c"
  moss: "#526d3d"
  olive: "#789454"
  sage: "#a6bc83"
  pistachio: "#a2ce73"
  porcelain: "#f4f7e9"
  ivory: "#fcfdf7"
  carbon: "#0c0d0c"
  charcoal: "#292b29"
  graphite: "#363836"
  ink: "#121712"
  success: "#a2ce73"
  active: "#b6d68e"
  pending: "#e7c779"
  declined: "#e78d80"
  revoked: "#a5a8a1"
  pending-settlement: "#bccfa6"
  settled: "#93c966"
typography:
  display:
    fontFamily: "Manrope Variable, Manrope, Plus Jakarta Sans, sans-serif"
    fontWeight: 600
    lineHeight: 1.04
    letterSpacing: "-0.04em"
  body:
    fontFamily: "Geist Variable, Geist, DM Sans, sans-serif"
    fontSize: "16px"
    lineHeight: 1.5
  mono:
    fontFamily: "IBM Plex Mono, Geist Mono, ui-monospace, monospace"
rounded:
  shell: "32px"
  panel: "36px"
  card: "28px"
  control: "18px"
  pill: "999px"
spacing:
  xs: "8px"
  sm: "12px"
  md: "16px"
  lg: "22px"
  xl: "28px"
  2xl: "32px"
components:
  button-lime:
    backgroundColor: "{colors.pistachio}"
    textColor: "#102112"
    rounded: "{rounded.pill}"
    padding: "11px 20px"
    height: "44px"
  button-black:
    backgroundColor: "{colors.carbon}"
    textColor: "{colors.ivory}"
    rounded: "{rounded.pill}"
    padding: "11px 20px"
    height: "44px"
  button-quiet:
    backgroundColor: "rgba(255, 255, 255, 0.06)"
    textColor: "rgba(252, 253, 247, 0.82)"
    rounded: "{rounded.pill}"
    padding: "11px 20px"
    height: "44px"
  button-danger:
    backgroundColor: "{colors.declined}"
    textColor: "#2a100c"
    rounded: "{rounded.pill}"
    padding: "11px 20px"
    height: "44px"
  circle-button:
    backgroundColor: "rgba(252, 253, 247, 0.08)"
    textColor: "{colors.ivory}"
    rounded: "50%"
    width: "42px"
    height: "42px"
  input-field:
    backgroundColor: "rgba(252, 253, 247, 0.06)"
    textColor: "{colors.ivory}"
    rounded: "14px"
    padding: "10px 14px"
    height: "44px"
  status-pill:
    backgroundColor: "rgba(252, 253, 247, 0.08)"
    textColor: "rgba(252, 253, 247, 0.82)"
    rounded: "{rounded.pill}"
    padding: "6px 11px"
  merchant-card:
    backgroundColor: "{colors.porcelain}"
    textColor: "#101210"
    rounded: "30px"
    padding: "22px"
  nested-panel:
    backgroundColor: "{colors.charcoal}"
    textColor: "{colors.ivory}"
    rounded: "24px"
    padding: "16px"
  nav-capsule:
    backgroundColor: "rgba(18, 42, 27, 0.26)"
    textColor: "rgba(252, 253, 247, 0.85)"
    rounded: "{rounded.pill}"
    padding: "5px"
    height: "48px"
---

# Design System: MANDATE

## Overview

**Creative North Star: "Botanical Glass"**

Botanical Glass: deep forest-green textured paper, one large translucent olive application shell, carbon-black financial workspaces, cream merchant cards and pistachio confirmations. Editorial fintech typography meets soft brutalism: oversized Manrope figures, tight tracking, generous negative space, thin outlined pills and small circular controls. No neon gradients, glowing borders, generic crypto coins or decorative glass-card stacks.

**Key Characteristics:**
- One translucent olive shell over a textured forest ground; the shell is the only large glass surface.
- Financial work happens on carbon-black panels; merchant obligations sit on cream cards for contrast.
- Pistachio confirms; muted coral explains every decline; amber marks anything waiting on the customer.
- Oversized Manrope figures with tabular numerals; IBM Plex Mono for payment codes, hashes and API examples.
- Soft offset shadows and hairline borders; depth never comes from glow.

## Colors

A restrained botanical palette: forest and olive ground the interface, cream carries merchant content, and semantic accents stay scarce enough to keep status legible.

### Primary
- **Forest** (`#10291b`): page ground and outermost background.
- **Pistachio** (`#a2ce73`): primary action and confirmation color; used for `btn-lime`, focus rings, selection and approved states.

### Secondary
- **Olive** (`#789454`): translucent application shell gradient anchor.
- **Moss** (`#526d3d`): secondary surfaces and the funding panel gradient.
- **Pine** (`#203d2c`): environmental light and deep panel tones.
- **Sage** (`#a6bc83`): secondary surfaces and scrollbar tones.

### Neutral
- **Porcelain** (`#f4f7e9`) and **Ivory** (`#fcfdf7`): merchant cards and primary text on dark surfaces.
- **Carbon** (`#0c0d0c`), **Charcoal** (`#292b29`) and **Graphite** (`#363836`): financial panels, nested panels and controls.
- **Ink** (`#121712`): primary text on cream surfaces.

### Semantic
- Active `#b6d68e`, pending `#e7c779`, declined `#e78d80`, revoked `#a5a8a1`, pending settlement `#bccfa6`, settled `#93c966`.
- Semantic tints use the same hue at 12–18% alpha for backgrounds and 30–36% alpha for borders; text stays at AA contrast.

### Named Rules
**The One Confirmation Color Rule.** Pistachio is the only color allowed to confirm success or prompt the next step. If two things on a screen both look like primary actions, one of them is wrong.

**The Coral Explains Rule.** Declined states always use `#e78d80` and always name the rejected rule; color alone never carries the failure.

## Typography

**Display font:** Manrope Variable (`Manrope`, `Plus Jakarta Sans` fallback), 500–700, tight tracking to `-0.055em`, tabular numerals for figures.

**Body font:** Geist Variable (`Geist`, `DM Sans` fallback); DM Sans remains the preferred body face for a connected build where Geist is unavailable.

**Mono font:** IBM Plex Mono (`Geist Mono`, `ui-monospace` fallback) for payment codes, transaction hashes and API/code examples.

### Hierarchy
- **Hero / Display** (600, `clamp(2.9rem, 7.3vw, 7.4rem)`, 0.9 line-height, `-0.065em` tracking): landing headline only.
- **Section title** (600, `clamp(2.25rem, 4.8vw, 4.6rem)`, 0.98 line-height, `-0.055em` tracking): major page sections.
- **Page heading** (600, `clamp(2.1rem, 3.5vw, 3.4rem)`, 0.98 line-height, `-0.055em` tracking): dashboard and console titles.
- **Body** (Geist, 16px, 1.5 line-height, near 68ch measure): supporting copy and descriptions.
- **Label** (Geist, 9.5–13px, 500–600, 0.08em tracking when uppercase): metadata, stat labels and status pills.
- **Currency** (Manrope, 0.42em raised superscript, 600): sits beside financial figures with a 0.16em gap; numerals are tabular and never shift width.

## Layout

- Centered olive glass shell `min(1440px, 94vw)` with `32px` radius and `24px 28px 30px` padding.
- Forest texture and noise surround the shell and show through the public landing composition.
- Top navigation is a floating capsule, never a vertical sidebar on desktop. Active item is a solid black pill (`#090a09`) with a pistachio icon.
- Dashboard composition: compact header, oversized title and utilisation ring, three metrics, filter row, two-column bento with a primary black inspector and stacked cream cards.
- Cards use 28–36px radii; controls use capsules or small 36–44px circles. Depth is a soft offset shadow, never a zero-offset halo.
- Mobile keeps the same order: brand, balance, utilisation, quick controls, filters, inspector, cards, bottom navigation. Responsive overrides group at `1080px` and `900px`, tighten at `720px` and `520px`, and add compact mobile rules at `620px` and `420px`.
- Spacing rhythm: 8 / 12 / 16 / 22 / 28 / 32px; 12–14px gaps inside controls, 14–18px between cards, 24–32px between major sections.

## Elevation & Depth

Depth is tonal first and shadow second. Carbon panels sit flat inside the shell; cream cards lift off the olive ground with a soft offset shadow. Nothing glows.

**Shadow Vocabulary**
- **Shell** (`0 36px 100px rgba(0, 0, 0, 0.26)` plus a 1px inset top highlight): the application shell only.
- **Card** (`0 16px 38px rgba(4, 14, 8, 0.18)` plus a 1px inset top highlight): merchant cards and raised cream surfaces.
- **Soft** (`0 8px 24px rgba(4, 14, 8, 0.14)`): buttons, avatars and small floating controls.
- **Selected** (`0 0 0 2px rgba(162, 206, 115, 0.78)` plus card shadow): the currently inspected card; selection is a ring, not a glow.
- **Nested** (tonal gradient, no outer shadow): charcoal and moss panels inside the inspector.

## Shapes

- The shell is a large rounded rectangle (`32px`); inner panels step down through `36px`, `30px`, `28px`, `24px` and `16px` radii.
- Controls are pills (`999px`) or 36–44px circles; inputs use a softer `14px` radius.
- Merchant marks are squircle badges (`10px`, `15px`, `20px` for sm/md/lg) with a 1px hairline border.
- Borders are hairline (`1px`) and low-alpha; selected and focus states use a 2px pistachio ring with 3px offset.
- No double borders, no clipped corners, no decorative notches.

## Components

Implemented in `app/globals.css`; React primitives live in `components/Brand.tsx` and `components/AppShell.tsx`.

**Buttons** — capsule controls (`min-height: 44px`, `padding: 11px 20px`, 13.5px/600) with 220–240ms hover and active transitions and a 1px lift on hover.
- `btn-lime`: pistachio gradient with dark ink text (`#102112`) and an inset top highlight; primary next step only.
- `btn-black`: carbon fill with ivory text; secondary primary action on cream or olive surfaces.
- `btn-quiet` / `btn-dark-ghost` / `btn-glass`: translucent fills for secondary and in-panel actions; `btn-glass` adds 14px backdrop blur.
- `btn-danger` / `btn-danger-ghost`: muted coral for destructive confirmation; never solid red.
- `btn-small` (`min-height: 34px`, `padding: 7px 13px`, 12.5px) inside dense inspector rows and approval notes.

**Circle buttons** — 42px (38px in panels) circles with hairline borders; icon-only actions carry an `aria-label` and a visible label where the action is destructive.

**Status pills** — `padding: 6px 11px`, `11.5px/600`, pill radius, 6px status dot. Dark surfaces use translucent semantic tints; cream surfaces flip to dark ink (`#2a3b2c`) with low-alpha fills.

**Merchant cards** — cream gradient (`#f8faef` → `#f4f7e9` → `#edf2df`), `30px` radius, 22px padding, `min-height: 228px`. Hover lifts 4px; selected adds a 2px pistachio ring; focus-visible uses a 2px pistachio outline with 3px offset.

**Nested panels** — `24px` radius, 16px padding, charcoal (`#252825`–`#2d302d`) or moss gradient (`#557142` → `#3c5733`) inside the black inspector; 12px vertical gap and hairline border.

**Inputs** — 44px minimum height, `14px` radius, translucent ivory fill, 14px text. Focus switches the border to pistachio and adds a `0 0 0 3px rgba(162, 206, 115, 0.14)` ring; dark inputs use `#1e211e`.

**Navigation** — floating capsule with 5px padding, translucent forest fill and 14px backdrop blur; links are 13px/500 pills with a 7px icon gap. Active link is carbon black with a pistachio icon.

**Merchant marks and avatars** — 30/46/62px squircle marks with merchant-specific cream gradients; 42px circular avatars with a 1.5px light border.

**Financial figures** — Manrope display with tabular numerals, `-0.055em` tracking, a raised 0.42em currency symbol and an optional 0.24em uppercase code label.

## Do's and Don'ts

### Do:
- **Do** keep pistachio `#a2ce73` for confirmation and forward action, and use `#e7c779` when something is waiting on the customer.
- **Do** name the exact rejected rule and confirm balances did not change in every declined state.
- **Do** use Manrope display figures with tabular numerals for all amounts, and IBM Plex Mono for codes, hashes and API examples.
- **Do** keep every control labelled; approval, pause and revoke never share an ambiguous icon alone.
- **Do** show merchant identity, reference, amount, frequency, duration and funding source before activation.
- **Do** preserve the 44px minimum touch target and the 2px/3px pistachio focus ring everywhere.
- **Do** verify at 1440, 390 and 320px; the dashboard must keep its order and never overflow horizontally.
- **Do** honor `prefers-reduced-motion` by removing transforms and staggered reveals while keeping all states and controls intact.

### Don't:
- **Don't** use neon gradients, glowing borders, generic crypto coins or decorative glass-card stacks.
- **Don't** introduce a second confirmation color; two competing primary actions means one is wrong.
- **Don't** let glass blur spread beyond the shell and floating navigation; financial surfaces stay opaque carbon.
- **Don't** use coral for decoration; it always means a declined or destructive state.
- **Don't** replace the floating capsule navigation with a desktop sidebar.
- **Don't** use pure white or pure black for body text; use ivory, ink and the documented low-alpha neutrals.
- **Don't** animate layout properties except intentional chart bars; reveals and state changes use transform, opacity, color, border-color and box-shadow within 220–420ms using `cubic-bezier(.22,1,.36,1)`.
- **Don't** treat the payment code as a bearer instrument; activation is always a separate customer approval.

## Motion

- Authored moments: credential settles into place; selected merchant content cross-fades; payment path fills on confirmation; declined status appears as a muted coral stop with a reason; settlement receipt tiles gather into merchant stacks.
- Navigation transitions 280–340ms; panel/card transitions 320–420ms; eased with `cubic-bezier(.22,1,.36,1)`.
- Numbers use tabular digits and only animate when a value changes.
- `prefers-reduced-motion` removes transforms and staggered reveals while keeping all states and controls intact.

## Interaction and content rules

- Every control has a clear action label; approval, pause and revoke never share an ambiguous icon alone.
- Payment code entry is not sufficient for a charge: activation always shows merchant identity, reference, amount, frequency, duration and funding source before approval.
- Declined states name the rejected rule and confirm balances did not change.
- Simulated and live/testnet states are labelled distinctly.
- Browser surfaces (selection, focus rings, scrollbars, caret) use the same palette.
