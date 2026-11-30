# UX and Visual Design Guidelines

## Visual direction

Working direction: an editorial archive for discovery combined with a focused creative workspace for generation.

Current palette, redesigned on 2026-12-01:

- Cool canvas: `#F5F7FC`
- White surface: `#FFFFFF`
- Ink: `#172136`
- Cobalt action: `#3659E3`
- Soft blue: `#EDF1FF`
- Border: `#DFE5EF`

Use white panels on the cool canvas, ink for headings, and cobalt for primary actions. Reserve blue and peach illustration accents for the homepage possibilities board. These illustrations are CSS; there is no background video download.

The public homepage applies this palette with editorial hierarchy, fine borders, asymmetric content blocks, a responsive layout, visible focus styles, a skip link, and reduced-motion support. Sample content is labelled and appears only when the backend is not configured. A configured catalog outage displays an error.

Typography uses locally available system fonts; the app does not fetch Google Fonts during builds or page visits.

## Avoid generic AI aesthetics

- Do not use purple/blue gradients on every section.
- Do not fill the page with identical rounded cards.
- Do not use random AI-generated decorative imagery as a substitute for art direction.
- Do not animate everything or create motion that slows the user down.
- Prefer clear type hierarchy, editorial spacing, asymmetric but usable layouts, intentional borders and meaningful labels.

## Navigation and information architecture

Current public navigation exposes Explore prompts, Prompt studio, and How it works. The footer includes admin access. Mobile navigation supports keyboard focus and Escape to close. Future voice and workspace destinations should be added only when they work.

## Talk to Prompt interaction rules

- Display recording state clearly: ready, requesting permission, recording, transcribing, reviewing, processing, completed, and failed.
- Show an obvious stop/finish control and allow transcript corrections.
- Always provide text input as an alternative.
- Show the extracted requirements in ordinary language before final generation.
- Ask only necessary questions; prefill what can be reliably inferred and label inferred values for confirmation when important.
- Distinguish “Generate reusable prompt” from “Do task now.”
- Keep a copy button and an editable prompt output visible after completion.

## Components and states

Every interactive component needs accessible labels, keyboard support, focus indication and suitable states: idle, hover, active, disabled, loading, success and error as applicable. Include empty states and explanatory errors.

## Responsive and accessibility requirements

- Design mobile-first, then enhance desktop layouts.
- Do not require a pointer to operate the app.
- Use semantic headings and landmarks, proper labels and accessible dialogs.
- Ensure sufficient contrast; never communicate status only with color.
- Respect `prefers-reduced-motion`.
- Avoid automatically starting microphone recording or playing audio.
- Make uploads, transcript review and generated output usable at narrow widths.

## Content design

Use direct, human language and concrete labels. Prefer “Create a 5-mark exam answer” over abstract AI terminology. Explain when a result is a draft, a reusable prompt or an AI-generated answer. Never promise guaranteed results or exam predictions.

## Prompt catalog and editor - 2026-11-30

The catalog uses a stable row-ordered grid (three columns on desktop, two on tablet, one on phones). Media preserves its full composition; titles, categories and copy/save/share controls remain outside the image. Videos use native controls rather than autoplay. Failed media has a text fallback. Copy failures direct users to selectable prompt text on the detail page.

To add a prompt, open Admin > Prompts > Add prompt. Enter a title and prompt text, optionally add a description/category/tags, then choose an image or video file. JPG/PNG/WebP images are limited to 15 MB and MP4/WebM videos to 50 MB. Set Status to Draft or Published and select Save prompt / Save & publish. Files upload as part of saving; publication follows successful uploads. If an upload fails, retry within the editor; do not create another prompt. Reloading requires reselecting local files and reopening the saved record from the catalog. URLs, slug, visibility, access tier and attribution remain available in expanded settings. Existing media can be managed under Use a media URL or manage saved files.

Browser draft persistence is optional and best-effort. Authenticated writes still use the existing protected server endpoints and media validation. No browser check replaces server authorization.

## Shared pages and states - 2026-12-01

The shared header/footer wrap the library, studio, prompt details, and missing/error screens. Prompt details show selectable text alongside a contained image or native video player; live examples open in a new tab rather than a blocked embedded frame. The studio offers starter ideas, category/format controls, editable output, and copy feedback. Clearing its output keeps the editor available.

Admin uses the same palette with a compact workspace navigation, quick actions, readable tables, inline errors, and an editor preview that remains available on mobile. The login has a focused form and a link back to the library. The editor separates essential fields from optional advanced settings; import remains a separate workflow.

Media with a poster waits for interaction before downloading video; visible posterless videos may load metadata to provide a preview. All previews retain an error fallback. Public navigation uses Next.js links and route loading states. No before/after loading-time measurement is claimed.
