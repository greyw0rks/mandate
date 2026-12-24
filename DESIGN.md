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

<!-- impeccable:design-map -->
Name: MANDATE
Colors: forest #10291b, pine #203d2c, moss #526d3d, olive #789454, sage #a6bc83, pistachio #a2ce73, porcelain #f4f7e9, ivory #fcfdf7, carbon #0c0d0c, charcoal #292b29, graphite #363836, ink #121712, success #a2ce73, active #b6d68e (+5 more in the frontmatter)
Fonts: Manrope Variable (display); Geist Variable (body); IBM Plex Mono (mono)
Type sizes: body 16px
Spacing: xs 8px, sm 12px, md 16px, lg 22px, xl 28px, 2xl 32px
Radius: shell 32px, panel 36px, card 28px, control 18px, pill 999px
North Star: "Botanical Glass"
Rules:
- The One Confirmation Color Rule. Pistachio is the only color allowed to confirm success or prompt the next step.
- The Coral Explains Rule. Declined states always use `#e78d80` and always name the rejected rule; color alone never carries the failure.
Elevation:
- Shell: 0 36px 100px rgba(0, 0, 0, 0.26)
- Card: 0 16px 38px rgba(4, 14, 8, 0.18)
- Soft: 0 8px 24px rgba(4, 14, 8, 0.14)
- Selected: 0 0 0 2px rgba(162, 206, 115, 0.78)
- Nested (tonal gradient, no outer shadow): charcoal and moss panels inside the inspector.
Don't:
- Don't use neon gradients, glowing borders, generic crypto coins or decorative glass-card stacks.
- Don't introduce a second confirmation color; two competing primary actions means one is wrong.
- Don't let glass blur spread beyond the shell and floating navigation; financial surfaces stay opaque carbon.
- Don't use coral for decoration; it always means a declined or destructive state.
- Don't replace the floating capsule navigation with a desktop sidebar.
- Don't use pure white or pure black for body text; use ivory, ink and the documented low-alpha neutrals.
- Don't animate layout properties except intentional chart bars; reveals and state changes use transform, opacity, color, border-color and box-shadow within 220–420ms using `cubic-bezier(.22,1,.36,1)`.
- Don't treat the payment code as a bearer instrument; activation is always a separate customer approval.
Do:
- Do keep pistachio `#a2ce73` for confirmation and forward action, and use `#e7c779` when something is waiting on the customer.
- Do name the exact rejected rule and confirm balances did not change in every declined state.
- Do use Manrope display figures with tabular numerals for all amounts, and IBM Plex Mono for codes, hashes and API examples.
- Do keep every control labelled; approval, pause and revoke never share an ambiguous icon alone.
- Do show merchant identity, reference, amount, frequency, duration and funding source before activation.
- (+3 more)
Components (5): btn-lime, btn-black, btn-quiet, btn-danger, btn-small
Map: app/globals.css
Map: components/Brand.tsx
Map: components/AppShell.tsx
Full: .impeccable/design-full.md (read a section when you need its detail)
