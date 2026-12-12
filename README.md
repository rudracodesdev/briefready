# BriefReady — Zero-Assumption Project Scoping & Sign-Off Studio

BriefReady converts ambiguous client emails, Slack threads, and WhatsApp messages into cited, editable project briefs, conflict alerts, and client sign-off summaries—running locally in the browser with no external API keys.

## Live Demo
- Production App: https://briefready-dusky.vercel.app
- Repository: https://github.com/rudracodesdev/briefready

## Complete Feature List
- Saved Multi-Project Local Workspace: Saves multiple client projects, threads, brief edits, and checklists in localStorage across page reloads.
- Domain-Specific Audit Profiles: Tunes scope rules and checklists for Web / App Development, UI / UX Design, or Content / Marketing.
- Deterministic Requirement Audit: Classifies scoping dimensions into Confirmed, Unclear, or Missing with clickable verbatim quote offsets.
- Multi-Turn Client Thread & Version Diffs (v1 -> v2 -> v3): Logs sequential client replies, resolves To be confirmed fields automatically, and tracks readiness deltas per round.
- Contradiction & Scope-Creep Conflict Detector: Flags direct clashes between urgent timelines, tight budgets, missing brand assets, complex features, and v2+ scope additions, with 1-click trade-off question generation.
- Vague-Wording Detector: Highlights subjective qualifiers ("modern", "quickly", "ASAP", "simple") inline with risk explanations.
- Editable Draft Brief & Synced Deliverables Checklist: Defaults unstated items explicitly to To be confirmed and syncs manual confirmations with Open Decisions.
- Prioritised Client Questions (P1-P3): Editable, toggleable clarification questions ready to copy in one click.
- P1-Gated Client Sign-Off Export: Generates a formatted stakeholder sign-off document (copy or print-to-PDF) with an automated blocker check for unresolved P1 questions, TBC sections, and high-risk conflicts.
- Persistent Dark / Light Mode: Theme switcher persisted in localStorage.

## Technical Architecture
- Stack: Standard HTML5, CSS3 (CSS Custom Properties for Light/Dark theming), and modular Vanilla ES6+ JavaScript with zero third-party runtime dependencies.
- Files: index.html, styles.css, analyzer.js, samples.js, app.js.

## Running Locally
1. Clone the repository:
   git clone https://github.com/rudracodesdev/briefready.git
   cd briefready
2. Open index.html directly in a browser or serve locally with python -m http.server 8080.
