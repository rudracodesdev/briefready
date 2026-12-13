# BriefReady — Zero-Assumption Project Scoping & Sign-Off Studio

BriefReady converts ambiguous client emails, Slack threads, and WhatsApp messages into cited, editable project briefs, conflict alerts, and client sign-off summaries—running locally in the browser with zero external API keys or LLM guesswork.

## Live Demo
- **Production App:** https://briefready-dusky.vercel.app
- **Repository:** https://github.com/rudracodesdev/briefready

---

## Technical Architecture

BriefReady uses a zero-dependency, client-side modular architecture built with **HTML5**, **CSS3**, and **Vanilla ES6+ JavaScript**. All parsing, conflict detection, and project persistence execute locally inside the browser.

### High-Level Data Flow

    [Client Request (v1) + Follow-Up Replies (v2, v3...)]
                            |
                            v
      app.js :: buildCombinedTranscript()
      (Merges thread & tracks exact character offsets)
                            |
                            v
      analyzer.js :: BriefReadyAnalyzer.analyzeRequest()
      (Deterministic regex & lexicon scan -> Confirmed / Unclear / Missing,
       exact [start, end] quote spans, vague terms, TBC brief, P1-P3 questions)
                            |
            +---------------+---------------+
            |               |               |
            v               v               v
    resolveReplies()  applyDomain()   detectScopeConflicts()
    (Upgrades TBC     (Tunes rules:   (Flags timeline/budget
     fields across     Web, UI/UX,     clashes & v2+ scope
     v2/v3 turns)      or Content)     creep + P1 trade-offs)
            |               |               |
            +---------------+---------------+
                            |
                            v
      app.js :: Interactive Studio & Persistence Layer
      |-- Atomic Boundary Slicer (non-overlapping vague + quote highlights)
      |-- Version Timeline & Diffs (readiness delta tracking per turn)
      |-- localStorage Store (multi-project workspaces + Dark/Light theme)
      +-- Export & P1 Sign-Off Gate (.md download, clipboard, print/PDF sheet)

### Module Responsibilities

| File | Role & Responsibilities |
| :--- | :--- |
| `index.html` | Semantic Scoping & Sign-Off Studio layout: persistent workspace bar, domain profile switcher, sticky source-evidence panel, tabbed/expandable review workspace, and P1-gated Client Sign-Off modal. |
| `styles.css` | Responsive split-pane design system using CSS Custom Properties for Light/Dark theming, status badges, multi-layer text highlight styles, and `@media print` formatting for client sign-off PDFs. |
| `analyzer.js` | Stateless deterministic extraction engine (`window.BriefReadyAnalyzer.analyzeRequest`). Scans client text via word-boundary regexes and categorized vague-term lexicons, returning structured findings with zero-based character indices (`start`, `end`) and `To be confirmed` defaults. |
| `samples.js` | Curated client request scenarios (`window.BriefReadySamples`) covering vague requests, partial specifications, and multi-turn follow-up test cases. |
| `app.js` | Application state controller: manages multi-project `localStorage` persistence (`briefready_r3_projects_v1`), multi-turn `v1 -> v2 -> v3` version diffs, domain profile rules (`Web / App Dev`, `UI / UX Design`, `Content / Marketing`), cross-constraint conflict detection, checklist-to-brief synchronization, and the P1 blocker sign-off gate. |

### Key Implementation Decisions

1. **Zero-Hallucination Local Execution:** By avoiding runtime LLM APIs, BriefReady keeps client messages private in browser `localStorage` and guarantees that unstated deliverables, deadlines, and budgets remain explicitly marked `To be confirmed`.
2. **Boundary-Point Text Slicing:** To render passive vague-word underlines and active clicked quote highlights simultaneously without breaking HTML escaping or overlapping tags, `app.js` collects all `[start, end]` offsets into a sorted set of boundary points, slices the raw transcript into atomic segments, and wraps each segment cleanly.
3. **Offset-Preserving Multi-Turn Merging:** When follow-up replies (`v2`, `v3`) are logged, `buildCombinedTranscript()` records each turn's exact start offset so newly resolved findings still highlight the exact substring inside the reply.

---

## Complete Feature List
- **Saved Multi-Project Local Workspace:** Automatically saves multiple client projects, threads, brief edits, and checklists in `localStorage` across page reloads.
- **Domain-Specific Audit Profiles:** Tunes scope rules and checklists for **Web / App Development**, **UI / UX Design**, or **Content / Marketing**.
- **Deterministic Requirement Audit:** Classifies scoping dimensions into `Confirmed`, `Unclear`, or `Missing` with clickable verbatim quote offsets.
- **Multi-Turn Client Thread & Version Diffs (`v1 -> v2 -> v3`):** Logs sequential client replies, resolves `To be confirmed` fields automatically, and tracks readiness deltas per round.
- **Contradiction & Scope-Creep Conflict Detector:** Flags direct clashes between urgent timelines, tight budgets, missing brand assets, complex features, and `v2+` scope additions, with 1-click trade-off question generation.
- **Vague-Wording Detector:** Highlights subjective qualifiers (`"modern"`, `"quickly"`, `"ASAP"`, `"simple"`) inline with risk explanations.
- **Editable Draft Brief & Synced Deliverables Checklist:** Defaults unstated items explicitly to `To be confirmed` and syncs manual confirmations with Open Decisions.
- **Prioritised Client Questions (`P1–P3`):** Editable, toggleable clarification questions ready to copy in one click.
- **P1-Gated Client Sign-Off Export:** Generates a formatted stakeholder sign-off document (copy or print-to-PDF) with an automated blocker check for unresolved `P1` questions, TBC sections, and high-risk conflicts.
- **Persistent Dark / Light Mode:** Theme switcher persisted in `localStorage`.

---

## Running Locally
1. Clone the repository:
   git clone https://github.com/rudracodesdev/briefready.git
   cd briefready
2. Open `index.html` directly in any modern browser, or start a local server with `python -m http.server 8080`.
