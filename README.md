# BriefReady — Project Brief Review & Clarification Tool

BriefReady turns raw, ambiguous client project requests (from chat, Slack, or email) into a structured, verifiable, editable project brief without inventing unstated assumptions.

## Key Capabilities
1. **Side-by-Side Source Traceability:** Displays the exact original project request alongside the review with interactive phrase-offset highlighting.
2. **General-Purpose Extraction Across 5 Dimensions:** Extracts Deliverables & Scope, Features & Functionality (via both domain matchers and a coordinated-clause parser for unseen prompts), Timeline & Dates (including ISO/numeric dates and quarters), Responsibilities & Content Ownership, and Constraints & Definition of Done (multi-currency budgets, tech stack, and acceptance criteria).
3. **Strict Status Labeling (`Confirmed` / `Unclear` / `Missing`):** Every `Confirmed` and `Unclear` finding cites its verbatim phrase from the request; absent decisions are marked `Missing`.
4. **Vague Wording Detector:** Flags subjective or open-ended terms (`modern`, `simple`, `quickly`, `ASAP`, `clean`, `sleek`, `etc.`) and explains the exact decision left open.
5. **Zero-Hallucination Editable Brief & Synchronized Checklist:** Populates confirmed fields strictly from cited text, marks unresolved fields `To be confirmed`, allows one-click promotion of resolved items, and exports formatted Markdown (`.md`) or clipboard text.
6. **Prioritised Client Questions (`P1` / `P2` / `P3`) + Follow-Up Reply Re-Audit:** Generates copy-ready clarification questions and lets the user paste the client's reply back in to automatically re-audit and upgrade `To be confirmed` fields into cited facts.

## Multi-File Project Structure
```text
briefready/
├── index.html        # Semantic HTML5 layout, split-pane workspace & Client Reply Re-Audit UI
├── styles.css        # Responsive, print-ready design system with distinct Confirmed/Unclear/Missing badges
├── samples.js        # Benchmark snippet, realistic email/Slack samples & unseen B2B portal test case
├── analyzer.js       # Deterministic, zero-hallucination phrase & coordinated-clause extraction engine
├── app.js            # Interactive UI state, inline editing, checklist-brief sync, highlighting & export
├── README.md         # Quick start, architecture overview, live demo script & integrity disclosure
└── ROUND_1_PLAN.md   # Complete Round 1 submission document aligned with the 100-point rubric
```

## Quick Start (Zero Dependencies)
- Open `index.html` directly in any modern browser (Chrome, Firefox, Edge, Safari), **or**
- Serve locally with any static server:
  ```bash
  npx serve .
  # or
  python3 -m http.server 8080
  ```
- No API keys, backend servers, or external network requests are required.

## Live Judge Demo Walkthrough (2 Minutes)
1. Click **"Example: Modern Website Quickly"** to test the canonical benchmark input (`"Build a modern website quickly"`). Point out how BriefReady refuses to guess page counts or dates, flags `"modern"` and `"quickly"`, and marks missing fields `To be confirmed`.
2. Click **"Load Sample Reply"** in the bottom-left *Client Follow-Up Reply* box to demonstrate how pasting a client's answers re-audits the combined conversation and upgrades `To be confirmed` items into verbatim cited facts.
3. Paste any custom unseen prompt (or click **"Unseen Prompt: B2B Client Portal"**) to demonstrate general-purpose feature, ISO date (`2026-12-20`), and multi-currency (`€4,500`) extraction.

## Submission Integrity & Tool Disclosure
In accordance with event rules on **Submission Integrity** and **General Rules (#6, #7, #10)**:
- **Third-Party Libraries / Boilerplate:** None. All HTML, CSS, and JavaScript modules (`index.html`, `styles.css`, `samples.js`, `analyzer.js`, `app.js`) were authored specifically for BriefReady with zero external runtime libraries or templates.
- **External Services / Data:** None. All processing executes locally in client-side browser memory; user inputs are never transmitted externally.
- **AI Assistance Disclosure:** AI coding assistance was used during the official build window to help structure the multi-file codebase, refine deterministic regex/clause parsing rules, and draft documentation. All logic, edge-case testing, and product workflows were reviewed, verified, and tested by Rudra Pratap Jena (solo developer).
