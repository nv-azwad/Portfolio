# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users
- **Hiring managers and recruiters** reviewing Azwad for a full-time role, usually arriving from a CV, LinkedIn or a job application, often on a phone, with a few minutes to decide whether to reach out.
- **Freelance clients** (small businesses, property managers, community organisations) checking whether Azwad can build and run a real system for them.

## Product Purpose
Azwad Jilani's personal portfolio: one page at https://azwad-portfolio.vercel.app that shows who he is, what he has built and shipped, and how to reach him. Success is a visitor getting in touch (email, phone, the contact form) or opening his CV.

## Positioning
A developer whose work is in production for real people: condominium visitor and security systems, a mosque's app and dashboard, an NGO's donation verification app. He works across AI agents, automation, full-stack apps and security, and his own line is the anchor: "Good systems disappear."

## Operating Context
- Visitors read on phones as often as on laptops, frequently from a link in a message or application.
- The site is the proof of craft: its own build quality is evidence of the work.
- Deployed on Vercel from this repository; Vercel builds on Linux with `npm run build`.

## Capabilities and Constraints
- Stack: Vite 6, React 18, TypeScript, Tailwind 4, `motion` 12, lucide-react; the hero particle name is plain WebGL (no three.js, no GSAP) in a lazily loaded 7 kB chunk. Single page, prerendered at build time so the text is in the initial HTML.
- The contact form lives in the "Send a message" dialog (menu, Connect, or #message) and posts to Formspree. The CV is `public/assets/Azwad-Jilani-CV.pdf`.
- Project case studies live in `public/assets/reports/`.
- No commits, pushes or GitHub actions are made by agents; the owner pushes by hand from his personal account.
- Hosting and deployment config are not to be changed.

## Brand Commitments
- Palette v2 (owner's choice, 2026-12-16, replaces burgundy/champagne/copper): near-black `#1A1A1F` ground (about 60%), deep indigo `#2D2B55` raised surfaces and nav capsules (about 25%), champagne `#F0D9B5` text (about 10%), amber `#F4A62A` for the action, focus and one highlight per view (under 5%), slate violet `#6A5ACD` and orchid `#A678B9` for glows, hairlines and atmosphere. Slate violet is never text; orchid is text only on the ground. No other hues.
- Colour direction (owner, 2026-12-16): noticeably colourful but clean. Big, soft, saturated fields and a few punchy accents with plenty of empty space. The violet family (slate violet, indigo, orchid) is atmosphere and structure; amber is action and attention; orchid is links and secondary highlights; champagne is text. At most two or three colours per view and one saturated focal point. Intensity is one token, `--pop` in `src/styles/tokens.css`. Every text-on-gradient pair is checked at its worst point.
- Colour, round 3 (owner picked B, 2026-12-16): "toned down but bold and poppy". The ground is a deep indigo-tinted dark (#111027, indigo taken down in OKLCH); #1A1A1F stays for text on amber. Glows are light sources, not tints: a hot core (a lifted tint of the colour), a saturated middle, a fast fall-off, mix-blend-mode screen, and a thin horizontal flare. Amber lights on the left, violet on the right, above and below the name so the centre stays dark. `--pop` is fixed at 0.68 (B); `--light` scales every light source.
- Fonts: lesser-used, self-hosted families only. Not Inter, Roboto, Arial, system fonts, Geist, Newsreader, Space Grotesk, DM Sans, Manrope, Outfit, Plus Jakarta, Poppins, Playfair Display, Fraunces, Cormorant, Syne, Bricolage Grotesque, Instrument Serif or Instrument Sans.
- Must stay distinct from the owner's Trinovent website: a night and indigo world with saturated amber, never Trinovent's muted gold; a different type pairing; no chamfer; no alternating light and dark sections. No Trinovent text, name, logo, images or claims.
- Voice: plain, warm, confident, British spelling, no em dashes, no buzzwords, no hype. (The former hero line "Good systems disappear..." was removed from the site by the owner on 2026-12-16 and is not to be reused.)

## Evidence on Hand
- Seven real projects with descriptions, tags and links in `src/app/components/Projects.tsx`; Masjid details in `PORTFOLIO.md`.
- Screenshots in `public/assets/projects/`; case study PDFs for U4B and CubeXHome; the UAV final year project report.
- Education: BSc (Hons) Computer Science, Cybersecurity, Taylor's University, Jan 2022 to Apr 2026 (confirmed by the owner).
- Four certificates (Cisco Introduction to Cyber Security, Java Foundations, Advanced Python for Analytics, Evenesis Event Management) and two awards (Dean's List, March 2022; Inter-University Tournament Champion 2024).
- No testimonials, client logos, metrics or press. Never invent them. Headline stats (years, project counts, lines of code) were dropped on the owner's instruction.

## Product Principles
1. **The site is the proof.** Every detail is deliberate, because its craft is the first sample of the work.
2. **One clear action.** Getting in touch, with the CV as the second route.
3. **Honest content only.** Claim what is true and linkable; ask the owner when something is missing.
4. **Fast and calm.** Text on first paint, no layout shift, motion with a reason and a reduced-motion fallback.
5. **Real touch behaviour.** Mobile first: 16px inputs, stable heights, sideways swipes that never steal the page's vertical scroll.

## Accessibility & Inclusion
WCAG 2.2 AA: keyboard use everywhere, visible focus, alt text, semantic landmarks, AA contrast (champagne 12.6:1 and muted champagne 6.8:1 on the ground; orchid 5.0:1 as accent text on the ground only; amber buttons with night text 8.5:1; slate violet never carries text), and `prefers-reduced-motion` respected by every animation.
