/**
 * BriefReady — Round 3 Scoping, Conflict Detection & Sign-Off Controller
 * Implements:
 * 1. Persistent Multi-Project Local Workspace & Multi-Turn Thread (v1 -> v2 -> v3 diffs)
 * 2. Contradiction & Scope-Creep Conflict Detector
 * 3. Domain-Specific Audit Profiles (Web/App, UI/UX, Content) & P1 Client Sign-Off Gate
 */
(function () {
  "use strict";

  const STORAGE_KEY = "briefready_r3_projects_v1";
  const ACTIVE_ID_KEY = "briefready_r3_active_id_v1";

  const DOMAIN_PROFILES = {
    web: {
      id: "web",
      label: "Web / App Dev",
      checks: [
        {
          dimension: "Tech & Hosting",
          label: "Tech Stack, Auth & Hosting Scope",
          regex: /\b(?:react|next\.?js|vue|node|wordpress|shopify|webflow|stripe|auth|login|oauth|database|api|hosting|vercel|aws|cms|responsive|mobile)\b/i,
          foundNote: "Technical or platform requirement explicitly stated",
          missingNote: "Hosting, authentication, or third-party integration requirements not stated.",
          question: "Do you have a preferred tech stack, hosting platform, or third-party integrations (such as login, payments, or CMS)?",
          priority: "P2"
        }
      ],
      extraChecklist: [
        { key: "hosting", text: "Hosting, domain & deployment environment confirmed" }
      ]
    },
    design: {
      id: "design",
      label: "UI / UX Design",
      checks: [
        {
          dimension: "Brand & Design System",
          label: "Brand Guidelines, Colors & Typography",
          regex: /\b(?:brand\s+guidelines|style\s+guide|color\s+palette|typography|font|logo|figma|sketch|adobe\s+xd|design\s+system|wireframe|prototype)\b/i,
          foundNote: "Design system or brand reference explicitly mentioned",
          missingNote: "No brand guidelines, logo files, or design system specified.",
          question: "Will you provide existing brand guidelines, logos, and typography, or should brand direction be included in scope?",
          priority: "P1"
        },
        {
          dimension: "Device & States",
          label: "Responsive Breakpoints & Interactive States",
          regex: /\b(?:desktop|mobile|tablet|responsive|dark\s+mode|light\s+mode|hover|empty\s+state|loading\s+state|prototype)\b/i,
          foundNote: "Device targets or UI states explicitly specified",
          missingNote: "Responsive breakpoints (mobile/desktop) and edge-case UI states not specified.",
          question: "Which screen sizes (desktop, mobile, tablet) and interactive states require Figma designs?",
          priority: "P2"
        }
      ],
      extraChecklist: [
        { key: "figma", text: "Figma component library & responsive breakpoints confirmed" }
      ]
    },
    content: {
      id: "content",
      label: "Content / Marketing",
      checks: [
        {
          dimension: "Audience & Tone",
          label: "Target Audience, Tone & Channel",
          regex: /\b(?:target\s+audience|b2b|b2c|enterprise|founders|developers|tone|voice|seo|keywords|landing\s+page|blog|newsletter|linkedin|email\s+sequence|conversion)\b/i,
          foundNote: "Target audience, tone, or distribution channel stated",
          missingNote: "Target audience persona, brand voice, and primary conversion channel not defined.",
          question: "Who is the primary target audience, and what tone of voice or conversion action should the copy optimize for?",
          priority: "P1"
        },
        {
          dimension: "Source & Approver",
          label: "Subject-Matter Inputs & Final Approver",
          regex: /\b(?:interview|sme|subject\s+matter|product\s+docs|case\s+study|approv(?:e|al)|stakeholder|founder|marketing\s+lead)\b/i,
          foundNote: "Source inputs or review stakeholder identified",
          missingNote: "Source material provider and final copy approver not specified.",
          question: "Who will provide product source facts and sign off on final copy drafts?",
          priority: "P2"
        }
      ],
      extraChecklist: [
        { key: "seo", text: "Target audience, tone of voice & SEO keywords confirmed" }
      ]
    }
  };

  const state = {
    projects: [],
    activeProjectId: null,
    analysis: null,
    activeSampleId: null,
    activeFilter: "All",
    activeWsTab: "audit",
    expandAllPanels: false,
    activeHighlight: null,
    editableBrief: [],
    checklist: [],
    questions: [],
    conflicts: [],
    resolvedKeys: new Set()
  };

  const els = {
    projectTitleInput: document.getElementById("project-title-input"),
    projectSaveBadge: document.getElementById("project-save-badge"),
    savedProjectsSelect: document.getElementById("saved-projects-select"),
    btnNewProject: document.getElementById("btn-new-project"),
    btnSaveProject: document.getElementById("btn-save-project"),
    btnDeleteProject: document.getElementById("btn-delete-project"),
    profilePills: document.querySelectorAll(".profile-pill"),
    sampleButtons: document.getElementById("sample-buttons"),
    emptyStatePanel: document.getElementById("empty-state-panel"),
    emptySampleCards: document.getElementById("empty-sample-cards"),
    requestInput: document.getElementById("request-input"),
    inputMeta: document.getElementById("input-meta"),
    btnAnalyze: document.getElementById("btn-analyze"),
    btnClear: document.getElementById("btn-clear"),
    validationBanner: document.getElementById("validation-banner"),
    reauditBanner: document.getElementById("reaudit-banner"),
    summaryStrip: document.getElementById("summary-strip"),
    statConfirmed: document.getElementById("stat-confirmed"),
    statUnclear: document.getElementById("stat-unclear"),
    statMissing: document.getElementById("stat-missing"),
    statConflicts: document.getElementById("stat-conflicts"),
    statVague: document.getElementById("stat-vague"),
    statFilterButtons: document.querySelectorAll("[data-stat-filter]"),
    btnStatConflicts: document.getElementById("btn-stat-conflicts"),
    btnStatVague: document.getElementById("btn-stat-vague"),
    vagueSection: document.getElementById("vague-section"),
    readinessText: document.getElementById("readiness-text"),
    readinessBarFill: document.getElementById("readiness-bar-fill"),
    btnOpenSignoff: document.getElementById("btn-open-signoff"),
    signoffGatePill: document.getElementById("signoff-gate-pill"),
    reviewWorkspace: document.getElementById("review-workspace"),
    wsTabs: document.querySelectorAll(".ws-tab"),
    btnToggleAllPanels: document.getElementById("btn-toggle-all-panels"),
    wsPanelAudit: document.getElementById("ws-panel-audit"),
    wsPanelConflicts: document.getElementById("ws-panel-conflicts"),
    wsPanelBrief: document.getElementById("ws-panel-brief"),
    wsPanelQuestions: document.getElementById("ws-panel-questions"),
    tabCountAudit: document.getElementById("tab-count-audit"),
    tabCountConflicts: document.getElementById("tab-count-conflicts"),
    tabCountTbc: document.getElementById("tab-count-tbc"),
    tabCountQuestions: document.getElementById("tab-count-questions"),
    highlightedBox: document.getElementById("highlighted-request-box"),
    btnClearHighlight: document.getElementById("btn-clear-highlight"),
    threadVersionPill: document.getElementById("thread-version-pill"),
    threadHistoryList: document.getElementById("thread-history-list"),
    vagueCountPill: document.getElementById("vague-count-pill"),
    vagueList: document.getElementById("vague-list"),
    replyInput: document.getElementById("reply-input"),
    replyLoopStatus: document.getElementById("reply-loop-status"),
    btnFillSampleReply: document.getElementById("btn-fill-sample-reply"),
    btnClearReply: document.getElementById("btn-clear-reply"),
    btnReauditReply: document.getElementById("btn-reaudit-reply"),
    findingsList: document.getElementById("findings-list"),
    conflictsList: document.getElementById("conflicts-list"),
    filterTabs: document.querySelectorAll(".filter-tab"),
    briefFields: document.getElementById("editable-brief-fields"),
    btnResetBrief: document.getElementById("btn-reset-brief"),
    checklistItems: document.getElementById("checklist-items"),
    addChecklistForm: document.getElementById("add-checklist-form"),
    newChecklistInput: document.getElementById("new-checklist-input"),
    questionsList: document.getElementById("questions-list"),
    btnCopyQuestions: document.getElementById("btn-copy-questions"),
    btnCopyQuestionsTop: document.getElementById("btn-copy-questions-top"),
    btnCopyBrief: document.getElementById("btn-copy-brief"),
    btnCopyBriefTop: document.getElementById("btn-copy-brief-top"),
    btnDownloadMd: document.getElementById("btn-download-md"),
    toast: document.getElementById("toast"),
    signoffDialog: document.getElementById("signoff-dialog"),
    btnCloseSignoff: document.getElementById("btn-close-signoff"),
    signoffGateBanner: document.getElementById("signoff-gate-banner"),
    signoffOverrideRow: document.getElementById("signoff-override-row"),
    signoffOverrideCheck: document.getElementById("signoff-override-check"),
    signoffPreviewBox: document.getElementById("signoff-preview-box"),
    btnCopySignoff: document.getElementById("btn-copy-signoff"),
    btnPrintSignoff: document.getElementById("btn-print-signoff"),
    integrityDialog: document.getElementById("integrity-dialog"),
    btnIntegrityModal: document.getElementById("btn-integrity-modal"),
    btnCloseModal: document.getElementById("btn-close-modal")
  };

  let toastTimer = null;

  function showToast(message) {
    els.toast.textContent = message;
    els.toast.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      els.toast.classList.remove("show");
    }, 2800);
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function nowTimeLabel() {
    return new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  }

  async function copyToClipboard(text, successMsg) {
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(text);
        showToast(successMsg);
        return;
      }
    } catch (_) {}

    const helper = document.createElement("textarea");
    helper.value = text;
    helper.setAttribute("readonly", "");
    helper.style.position = "fixed";
    helper.style.left = "-9999px";
    document.body.appendChild(helper);
    helper.select();
    try {
      document.execCommand("copy");
      showToast(successMsg);
    } catch (_) {
      showToast("Clipboard unavailable. Please select and copy manually.");
    }
    document.body.removeChild(helper);
  }

  /* ---------------- Theme Toggle ---------------- */
  function initThemeToggle() {
    const btn = document.getElementById("btn-theme-toggle");
    const icon = document.getElementById("theme-icon");
    const label = document.getElementById("theme-label");
    if (!btn) return;

    function applyTheme(theme) {
      document.documentElement.setAttribute("data-theme", theme);
      try {
        localStorage.setItem("briefready-theme", theme);
      } catch (_) {}
      if (icon) icon.textContent = theme === "dark" ? "☀️" : "🌙";
      if (label) label.textContent = theme === "dark" ? "Light" : "Dark";
    }

    let initial = "light";
    try {
      const saved = localStorage.getItem("briefready-theme");
      if (saved === "dark" || saved === "light") initial = saved;
      else if (window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches) initial = "dark";
    } catch (_) {}

    applyTheme(initial);
    btn.addEventListener("click", () => {
      const current = document.documentElement.getAttribute("data-theme") === "dark" ? "dark" : "light";
      applyTheme(current === "dark" ? "light" : "dark");
    });
  }

  /* ---------------- Persistent Saved Projects (Improvement 1) ---------------- */
  function createEmptyProject(title = "Untitled Client Project") {
    return {
      id: "proj-" + Date.now() + "-" + Math.random().toString(36).slice(2, 6),
      title,
      profile: "web",
      updatedAt: new Date().toISOString(),
      initialText: "",
      turns: [],
      versionHistory: [],
      editableBrief: [],
      checklist: [],
      questions: [],
      addedConflictIds: []
    };
  }

  function getActiveProject() {
    let proj = state.projects.find((p) => p.id === state.activeProjectId);
    if (!proj) {
      proj = createEmptyProject();
      state.projects.unshift(proj);
      state.activeProjectId = proj.id;
    }
    return proj;
  }

  function persistProjectsToStorage(flashBadge = true) {
    const proj = getActiveProject();
    proj.title = (els.projectTitleInput.value || "").trim() || "Untitled Client Project";
    proj.initialText = els.requestInput.value;
    proj.updatedAt = new Date().toISOString();
    if (state.analysis) {
      proj.editableBrief = state.editableBrief.map((b) => ({ ...b }));
      proj.checklist = state.checklist.map((c) => ({ ...c }));
      proj.questions = state.questions.map((q) => ({ ...q }));
    }

    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state.projects));
      localStorage.setItem(ACTIVE_ID_KEY, state.activeProjectId);
    } catch (_) {}

    renderSavedProjectsDropdown();
    if (flashBadge && els.projectSaveBadge) {
      els.projectSaveBadge.textContent = "Saved " + nowTimeLabel();
    }
  }

  function loadProjectsFromStorage() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      const savedActive = localStorage.getItem(ACTIVE_ID_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length > 0) {
          state.projects = parsed;
          state.activeProjectId = parsed.some((p) => p.id === savedActive) ? savedActive : parsed[0].id;
          return;
        }
      }
    } catch (_) {}

    const initial = createEmptyProject("Client Scoping #1");
    state.projects = [initial];
    state.activeProjectId = initial.id;
  }

  function renderSavedProjectsDropdown() {
    if (!els.savedProjectsSelect) return;
    els.savedProjectsSelect.innerHTML = "";
    state.projects.forEach((p) => {
      const opt = document.createElement("option");
      opt.value = p.id;
      const ver = "v" + ((p.turns ? p.turns.length : 0) + 1);
      const lastHist = p.versionHistory && p.versionHistory.length ? p.versionHistory[p.versionHistory.length - 1] : null;
      const pctLabel = lastHist ? ` · ${lastHist.readiness}%` : " · Draft";
      opt.textContent = `${p.title} (${ver}${pctLabel})`;
      opt.selected = p.id === state.activeProjectId;
      els.savedProjectsSelect.appendChild(opt);
    });
  }

  function switchToProject(projectId) {
    const target = state.projects.find((p) => p.id === projectId);
    if (!target) return;
    state.activeProjectId = target.id;
    try {
      localStorage.setItem(ACTIVE_ID_KEY, state.activeProjectId);
    } catch (_) {}

    els.projectTitleInput.value = target.title;
    els.requestInput.value = target.initialText || "";
    els.replyInput.value = "";
    syncProfilePillsUI(target.profile || "web");
    updateWordCounter();
    renderSavedProjectsDropdown();

    if (target.initialText && target.initialText.trim()) {
      runFullProjectAudit({ preserveSavedEdits: true, isNewTurn: false });
    } else {
      hideResultsWorkspace();
    }
  }

  /* ---------------- Sample Scenarios ---------------- */
  function getEnrichedSamples() {
    const base = window.BriefReadySamples || [];
    return base.map((s, idx) => {
      const profile = idx === 1 ? "design" : idx === 2 ? "content" : "web";
      const v2Reply =
        s.sampleReply ||
        "We need 5 pages (Home, About, Services, Pricing, Contact). Target launch is 2026-12-28, budget is $3,500, and our team will provide all logo and copy assets.";
      const v3Reply =
        "Also can we add custom user login, Stripe subscription billing, and an admin analytics dashboard within that same deadline and budget?";
      return { ...s, profile, v2Reply, v3Reply };
    });
  }

  function loadSampleIntoInput(sample) {
    const proj = getActiveProject();
    proj.title = sample.label;
    proj.profile = sample.profile || "web";
    proj.turns = [];
    proj.versionHistory = [];
    proj.addedConflictIds = [];
    els.projectTitleInput.value = proj.title;
    syncProfilePillsUI(proj.profile);

    state.activeSampleId = sample.id;
    els.requestInput.value = sample.text;
    els.replyInput.value = "";
    updateWordCounter();
    updateActiveSampleChip();
    hideResultsWorkspace();
    persistProjectsToStorage();
    els.btnAnalyze.focus();
    showToast("Sample loaded — click 'Review Request & Build Brief' to start v1.");
  }

  function renderSampleButtons() {
    const samples = getEnrichedSamples();
    els.sampleButtons.innerHTML = "";
    els.emptySampleCards.innerHTML = "";

    samples.forEach((sample) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "sample-chip";
      btn.dataset.sampleId = sample.id;
      btn.textContent = sample.label;
      btn.addEventListener("click", () => loadSampleIntoInput(sample));
      els.sampleButtons.appendChild(btn);

      const card = document.createElement("button");
      card.type = "button";
      card.className = "scenario-card";
      card.innerHTML = `
        <div>
          <h4 class="scenario-card-title">${escapeHtml(sample.label)}</h4>
          <p class="scenario-card-preview">${escapeHtml(sample.text)}</p>
        </div>
        <span class="scenario-card-cta">Load Scenario (${DOMAIN_PROFILES[sample.profile].label}) →</span>
      `;
      card.addEventListener("click", () => loadSampleIntoInput(sample));
      els.emptySampleCards.appendChild(card);
    });
  }

  function updateActiveSampleChip() {
    els.sampleButtons.querySelectorAll(".sample-chip").forEach((chip) => {
      chip.classList.toggle("active", chip.dataset.sampleId === state.activeSampleId);
    });
  }

  function syncProfilePillsUI(profileId) {
    els.profilePills.forEach((pill) => {
      pill.classList.toggle("active", pill.dataset.profile === profileId);
    });
  }

  function updateWordCounter() {
    const val = els.requestInput.value.trim();
    const words = val ? val.split(/\s+/).filter(Boolean).length : 0;
    els.inputMeta.textContent = `${words} word${words === 1 ? "" : "s"} · ${els.requestInput.value.length} characters`;
  }

  function hideResultsWorkspace() {
    state.analysis = null;
    state.activeHighlight = null;
    state.resolvedKeys = new Set();
    els.validationBanner.classList.add("hidden");
    els.reauditBanner.classList.add("hidden");
    if (els.replyLoopStatus) els.replyLoopStatus.classList.add("hidden");
    els.summaryStrip.classList.add("hidden");
    els.reviewWorkspace.classList.add("hidden");
    els.emptyStatePanel.classList.remove("hidden");
  }

  /* ---------------- Multi-Turn Resolver, Domain Profiles & Conflict Detector ---------------- */
  function buildCombinedTranscript(initialText, turns) {
    const cleanInit = initialText.trim();
    if (!turns || turns.length === 0) {
      return {
        combinedText: cleanInit,
        turnSpans: [
          {
            version: "v1",
            label: "Initial Request",
            start: 0,
            end: cleanInit.length,
            text: cleanInit,
            timestamp: ""
          }
        ]
      };
    }

    let combined = `[Initial Request — v1]\n${cleanInit}`;
    const turnSpans = [
      {
        version: "v1",
        label: "Initial Request",
        start: "[Initial Request — v1]\n".length,
        end: combined.length,
        text: cleanInit,
        timestamp: ""
      }
    ];

    turns.forEach((t, idx) => {
      const ver = `v${idx + 2}`;
      const header = `\n\n[Client Reply #${idx + 1} — ${ver}]\n`;
      const start = combined.length + header.length;
      const body = t.text.trim();
      combined += header + body;
      turnSpans.push({
        id: t.id,
        version: ver,
        label: `Client Reply #${idx + 1}`,
        start,
        end: combined.length,
        text: body,
        timestamp: t.timestamp || ""
      });
    });

    return { combinedText: combined, turnSpans };
  }

  function resolveRepliesIntoAnalysis(result, combinedText, turnSpans) {
    const rules = [
      {
        dimPattern: /deliverable|page|scope/i,
        briefPattern: /deliverable|page|scope|overview/i,
        questionPattern: /page|deliverable|scope|screen/i,
        regex: /(?:\b\d+\s+(?:pages?|screens?|sections?|views?|articles?|posts?)\b[^.!?\n]*|(?:home|about|services|pricing|contact|dashboard|portal|blog|store|checkout)(?:\s*,\s*(?:home|about|services|pricing|contact|dashboard|portal|blog|store|checkout))+[^.!?\n]*)/i,
        notePrefix: "Confirmed in follow-up"
      },
      {
        dimPattern: /timeline|deadline|schedule|date/i,
        briefPattern: /timeline|deadline|schedule|launch/i,
        questionPattern: /timeline|deadline|launch|date|when/i,
        regex: /(?:(?:by|before|within|in|launch(?:\s+by)?|deadline(?:\s+is)?)\s+(?:\d{4}-\d{2}-\d{2}|(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s+\d{1,2}(?:,?\s+\d{4})?|\d+\s+(?:days?|weeks?|months?)|next\s+(?:week|month|friday|monday)|end\s+of\s+[a-z0-9\s]+)|\b\d{4}-\d{2}-\d{2}\b)/i,
        notePrefix: "Deadline confirmed in follow-up"
      },
      {
        dimPattern: /budget|cost|price|constraint/i,
        briefPattern: /budget|constraint|assumption/i,
        questionPattern: /budget|cost|price|range/i,
        regex: /(?:(?:budget(?:\s+is|\s+of)?|around|up\s+to|max(?:imum)?)\s*)?(?:[$€£₹]\s?\d[\d,]*(?:\.\d+)?(?:\s?[kK])?|\b\d[\d,]*\s?(?:USD|EUR|GBP|INR)\b)/i,
        notePrefix: "Budget confirmed in follow-up"
      },
      {
        dimPattern: /content|asset|copy|owner|responsibilit/i,
        briefPattern: /content|asset|responsibilit|owner/i,
        questionPattern: /content|copy|asset|logo|brand|image/i,
        regex: /(?:(?:we|client|i|our\s+team)\s+(?:will\s+)?(?:provide|supply|have|share|send)\s+(?:all\s+)?(?:the\s+)?(?:copy|text|content|images?|photos?|logo|branding|brand\s+guidelines|figma)[^.!?\n]*|(?:need|require)\s+copywriting[^.!?\n]*)/i,
        notePrefix: "Ownership confirmed in follow-up"
      },
      {
        dimPattern: /feature|functional/i,
        briefPattern: /feature|functional/i,
        questionPattern: /feature|functional|integrat/i,
        regex: /(?:(?:need|include|must\s+have|require|want|add)\s+[^.!?\n]*(?:form|login|auth|payment|stripe|cms|booking|search|dashboard|analytics|seo|responsive|api|billing|portal)[^.!?\n]*)/i,
        notePrefix: "Feature scope confirmed in follow-up"
      },
      {
        dimPattern: /design|style|visual|vague/i,
        briefPattern: /design|style|visual|overview/i,
        questionPattern: /design|style|reference|visual|look/i,
        regex: /(?:(?:style|design|look|aesthetic)\s+(?:like|similar\s+to|inspired\s+by)\s+[^.!?\n]+|(?:minimalist|dark\s+mode|light\s+mode|editorial|corporate)\s+(?:style|design|theme|look)[^.!?\n]*|https?:\/\/[^\s]+)/i,
        notePrefix: "Visual direction confirmed in follow-up"
      }
    ];

    const resolvedByTurn = {};

    turnSpans.slice(1).forEach((span) => {
      const turnResolved = [];
      rules.forEach((rule) => {
        const match = span.text.match(rule.regex);
        if (!match) return;

        const quote = match[0].trim();
        const start = span.start + match.index;
        const end = start + quote.length;
        let matchedAny = false;

        result.findings.forEach((f) => {
          if (f.status !== "Confirmed" && (rule.dimPattern.test(f.dimension) || rule.dimPattern.test(f.label))) {
            f.status = "Confirmed";
            f.quote = quote;
            f.start = start;
            f.end = end;
            f.note = `${rule.notePrefix} (${span.version}): "${quote}".`;
            matchedAny = true;
          }
        });

        if (matchedAny) {
          result.briefSections.forEach((b) => {
            if (b.isTBC && (rule.briefPattern.test(b.key) || rule.briefPattern.test(b.label))) {
              b.value = `${quote} (Confirmed in ${span.version})`;
              b.isTBC = false;
              turnResolved.push(b.label);
            }
          });

          result.checklist.forEach((c) => {
            if (c.status !== "Confirmed" && rule.dimPattern.test(c.text)) {
              c.status = "Confirmed";
              c.auditStatus = "Confirmed";
              c.text = c.text.replace(/\s*—\s*To be confirmed.*$/i, "") + ` — Confirmed (${span.version}): "${quote}"`;
            }
          });

          result.questions = result.questions.filter(
            (q) => !(rule.questionPattern.test(q.topic) || rule.questionPattern.test(q.question))
          );
        }
      });
      resolvedByTurn[span.version] = Array.from(new Set(turnResolved));
    });

    return resolvedByTurn;
  }

  function applyDomainProfile(result, combinedText, profileId) {
    const profile = DOMAIN_PROFILES[profileId] || DOMAIN_PROFILES.web;

    profile.checks.forEach((chk) => {
      const match = combinedText.match(chk.regex);
      if (match) {
        const quote = match[0].trim();
        const start = match.index;
        const end = start + quote.length;
        result.findings.push({
          status: "Confirmed",
          dimension: `${profile.label} · ${chk.dimension}`,
          label: chk.label,
          note: `${chk.foundNote}: "${quote}".`,
          quote,
          start,
          end
        });
      } else {
        result.findings.push({
          status: "Missing",
          dimension: `${profile.label} · ${chk.dimension}`,
          label: chk.label,
          note: chk.missingNote,
          quote: "",
          start: null,
          end: null
        });

        const alreadyAsked = result.questions.some((q) => q.topic === chk.dimension);
        if (!alreadyAsked) {
          result.questions.push({
            priority: chk.priority,
            topic: `${profile.label}: ${chk.dimension}`,
            question: chk.question,
            included: true
          });
        }
      }
    });

    profile.extraChecklist.forEach((item, idx) => {
      const exists = result.checklist.some((c) => c.text.toLowerCase().includes(item.key));
      if (!exists) {
        const matched = combinedText.match(profile.checks[0].regex);
        result.checklist.push({
          id: `chk-prof-${profile.id}-${idx}`,
          checked: false,
          auditStatus: matched ? "Confirmed" : "Missing",
          status: matched ? "Confirmed" : "To be confirmed",
          text: matched ? `${item.text}: "${matched[0].trim()}"` : `${item.text} — To be confirmed`
        });
      }
    });
  }

  /* ---------------- Contradiction & Scope-Creep Conflict Detector (Improvement 2) ---------------- */
  function detectScopeConflicts(initialText, turns, combinedText) {
    const conflicts = [];

    const urgentTimelineMatch = combinedText.match(
      /\b(?:asap|urgent|urgently|quickly|fast\s+turnaround|tomorrow|this\s+week|within\s+[1-5]\s+days?|in\s+[1-5]\s+days?|by\s+(?:friday|monday|tomorrow))\b/i
    );
    const complexFeatureMatch = combinedText.match(
      /\b(?:login|auth(?:entication)?|payment(?:s)?|stripe|checkout|admin\s+dashboard|analytics\s+dashboard|portal|booking\s+system|e-?commerce|store|custom\s+api|multi-?vendor|1\d\s+pages?)\b/i
    );

    if (urgentTimelineMatch && complexFeatureMatch) {
      conflicts.push({
        id: "conflict-timeline-complexity",
        severity: "High Risk",
        type: "contradiction",
        title: "Aggressive Timeline vs. High-Complexity Functional Scope",
        summary: `Client requested an urgent turnaround ("${urgentTimelineMatch[0]}") alongside complex engineering scope ("${complexFeatureMatch[0]}"), creating high delivery risk without phased milestones.`,
        quoteA: urgentTimelineMatch[0].trim(),
        quoteB: complexFeatureMatch[0].trim(),
        topic: "Timeline vs. Scope Trade-Off",
        tradeOffQuestion: `You mentioned "${urgentTimelineMatch[0]}" alongside "${complexFeatureMatch[0]}". Would you prefer launching a core MVP first on that date and shipping advanced features in Phase 2, or extending the launch timeline?`
      });
    }

    const lowBudgetMatch = combinedText.match(
      /(?:\b(?:tight\s+budget|low\s+budget|small\s+budget|minimal\s+budget|cheap|inexpensive)\b|[$€£]\s?(?:[1-8]\d{2})\b|₹\s?(?:[1-4]?\d,?\d{3})\b)/i
    );
    if (lowBudgetMatch && complexFeatureMatch) {
      conflicts.push({
        id: "conflict-budget-scope",
        severity: "High Risk",
        type: "contradiction",
        title: "Constrained Budget vs. Multi-Feature Scope",
        summary: `Stated budget constraint ("${lowBudgetMatch[0]}") conflicts with custom application features ("${complexFeatureMatch[0]}").`,
        quoteA: lowBudgetMatch[0].trim(),
        quoteB: complexFeatureMatch[0].trim(),
        topic: "Budget vs. Scope Alignment",
        tradeOffQuestion: `Given the budget of "${lowBudgetMatch[0]}" and requested "${complexFeatureMatch[0]}", which deliverables are strict must-haves for v1 so we keep scope within budget?`
      });
    }

    const vagueDesignMatch = combinedText.match(/\b(?:modern|sleek|minimalist|eye-catching|stunning)\b/i);
    const missingAssetsMatch = combinedText.match(/\b(?:need\s+copywriting|no\s+logo|don't\s+have\s+content|no\s+brand)\b/i);
    if (urgentTimelineMatch && (vagueDesignMatch || missingAssetsMatch)) {
      const sideB = missingAssetsMatch ? missingAssetsMatch[0].trim() : `${vagueDesignMatch[0].trim()} (no brand guidelines specified)`;
      conflicts.push({
        id: "conflict-assets-timeline",
        severity: "Schedule Risk",
        type: "contradiction",
        title: "Immediate Launch vs. Unsettled Brand / Content Inputs",
        summary: `Urgent schedule ("${urgentTimelineMatch[0]}") depends on unresolved creative direction ("${sideB}").`,
        quoteA: urgentTimelineMatch[0].trim(),
        quoteB: sideB,
        topic: "Asset Readiness vs. Launch Date",
        tradeOffQuestion: `To hit "${urgentTimelineMatch[0]}", when can final brand references and copy be locked so design and build aren't blocked?`
      });
    }

    // Multi-turn scope creep check (v2+ introducing new major deliverables not in v1)
    if (turns && turns.length > 0) {
      const v1Lower = initialText.toLowerCase();
      const creepPatterns = [
        /\b(?:login|auth(?:entication)?|user\s+portal)\b/i,
        /\b(?:stripe|payment(?:s)?|billing|checkout|subscription)\b/i,
        /\b(?:admin\s+dashboard|analytics\s+dashboard|cms)\b/i,
        /\b(?:mobile\s+app|ios|android|multi-?language|seo\s+audit)\b/i
      ];

      turns.forEach((t, idx) => {
        const ver = `v${idx + 2}`;
        creepPatterns.forEach((pat) => {
          const m = t.text.match(pat);
          if (m && !pat.test(v1Lower)) {
            const addedTerm = m[0].trim();
            const sameBudgetOrDate = /\b(?:same\s+(?:deadline|timeline|budget|date)|within\s+that\s+same)\b/i.test(t.text);
            conflicts.push({
              id: `conflict-creep-${ver}-${addedTerm.toLowerCase().replace(/\s+/g, "-")}`,
              severity: "Scope Creep",
              type: "creep",
              title: `New Scope Added in ${ver} ("${addedTerm}")${sameBudgetOrDate ? " Without Timeline/Budget Change" : ""}`,
              summary: `"${addedTerm}" was introduced in ${ver} and was not part of the original v1 request.${sameBudgetOrDate ? " Client also asked to keep the original deadline/budget unchanged." : ""}`,
              quoteA: "v1 Initial Request (not included)",
              quoteB: `${ver}: "${addedTerm}"`,
              topic: `Scope Change (${ver})`,
              tradeOffQuestion: `Adding "${addedTerm}" in ${ver} expands our original v1 scope—should we update the timeline and estimate accordingly, or treat it as a separate Phase 2 milestone?`
            });
          }
        });
      });
    }

    const seen = new Set();
    return conflicts.filter((c) => {
      if (seen.has(c.id)) return false;
      seen.add(c.id);
      return true;
    });
  }

  function computeReadinessPercent(stats) {
    const total = stats.confirmed + stats.unclear + stats.missing;
    return total > 0 ? Math.round((stats.confirmed / total) * 100) : 0;
  }

  function runFullProjectAudit({ preserveSavedEdits = false, isNewTurn = false, prevStats = null, prevTbcKeys = null } = {}) {
    const raw = els.requestInput.value;
    const proj = getActiveProject();

    const baseCheck = window.BriefReadyAnalyzer.analyzeRequest(raw, "");
    if (baseCheck.isEmpty) {
      els.validationBanner.textContent =
        "Please paste an initial project request (or select a sample scenario above) before building a brief.";
      els.validationBanner.classList.remove("hidden");
      return false;
    }

    els.validationBanner.classList.add("hidden");

    const { combinedText, turnSpans } = buildCombinedTranscript(raw, proj.turns);
    const rawResult = window.BriefReadyAnalyzer.analyzeRequest(combinedText, "");

    const result = {
      ...rawResult,
      originalText: combinedText,
      turnSpans,
      stats: { ...rawResult.stats },
      findings: rawResult.findings.map((f) => ({ ...f })),
      briefSections: rawResult.briefSections.map((b) => ({ ...b })),
      checklist: rawResult.checklist.map((c) => ({ ...c })),
      questions: rawResult.questions.map((q) => ({ ...q })),
      vagueTerms: rawResult.vagueTerms.map((v) => ({ ...v }))
    };

    const resolvedByTurn = resolveRepliesIntoAnalysis(result, combinedText, turnSpans);
    applyDomainProfile(result, combinedText, proj.profile || "web");
    const conflicts = detectScopeConflicts(raw.trim(), proj.turns, combinedText);

    result.stats.confirmed = result.findings.filter((f) => f.status === "Confirmed").length;
    result.stats.unclear = result.findings.filter((f) => f.status === "Unclear").length;
    result.stats.missing = result.findings.filter((f) => f.status === "Missing").length;
    result.stats.conflictCount = conflicts.length;

    const totalDims = result.stats.confirmed + result.stats.unclear + result.stats.missing;
    const newReadiness = computeReadinessPercent(result.stats);
    const currentVersion = `v${proj.turns.length + 1}`;

    state.analysis = result;
    state.conflicts = conflicts;
    state.activeHighlight = null;

    if (preserveSavedEdits && proj.editableBrief && proj.editableBrief.length > 0) {
      state.editableBrief = proj.editableBrief.map((b) => ({ ...b }));
      state.checklist = proj.checklist.map((c) => ({ ...c }));
      state.questions = proj.questions.map((q) => ({ ...q }));
    } else {
      proj.addedConflictIds = [];
      state.editableBrief = result.briefSections.map((b) => ({ ...b }));
      state.checklist = result.checklist.map((c) => ({ ...c }));
      state.questions = result.questions.map((q) => ({ ...q }));
    }

    state.resolvedKeys = new Set();
    if (isNewTurn && prevTbcKeys) {
      state.editableBrief.forEach((b) => {
        if (prevTbcKeys.has(b.key) && !b.isTBC) {
          state.resolvedKeys.add(b.key);
        }
      });
    }

    if (!preserveSavedEdits) {
      const resolvedLabels = Array.from(state.resolvedKeys).map((k) => {
        const found = state.editableBrief.find((f) => f.key === k);
        return found ? found.label : k;
      });

      if (proj.turns.length === 0) {
        proj.versionHistory = [
          {
            version: "v1",
            label: "Initial Request",
            timestamp: nowTimeLabel(),
            confirmed: result.stats.confirmed,
            total: totalDims,
            readiness: newReadiness,
            resolvedFields: [],
            conflictsCount: conflicts.length
          }
        ];
      } else if (isNewTurn) {
        const prevReadiness = prevStats ? computeReadinessPercent(prevStats) : 0;
        const prevConf = prevStats ? prevStats.confirmed : 0;
        proj.versionHistory.push({
          version: currentVersion,
          label: `Client Reply #${proj.turns.length}`,
          timestamp: nowTimeLabel(),
          confirmed: result.stats.confirmed,
          total: totalDims,
          readiness: newReadiness,
          confirmedDelta: result.stats.confirmed - prevConf,
          readinessBefore: prevReadiness,
          resolvedFields: resolvedLabels,
          conflictsCount: conflicts.length
        });

        const diffMsg = `${currentVersion} Logged: Confirmed ${prevConf} → ${result.stats.confirmed} · Readiness ${prevReadiness}% → ${newReadiness}% · ${resolvedLabels.length} TBC field${resolvedLabels.length === 1 ? "" : "s"} resolved · ${conflicts.length} active conflict${conflicts.length === 1 ? "" : "s"}.`;
        els.reauditBanner.textContent = diffMsg;
        els.reauditBanner.classList.remove("hidden");
        if (els.replyLoopStatus) {
          els.replyLoopStatus.textContent = `✓ ${diffMsg}`;
          els.replyLoopStatus.classList.remove("hidden");
        }
      }
    }

    if (!isNewTurn) {
      els.reauditBanner.classList.add("hidden");
      if (els.replyLoopStatus) els.replyLoopStatus.classList.add("hidden");
    }

    els.statConfirmed.textContent = result.stats.confirmed;
    els.statUnclear.textContent = result.stats.unclear;
    els.statMissing.textContent = result.stats.missing;
    els.statConflicts.textContent = conflicts.length;
    els.statVague.textContent = result.stats.vagueCount;

    const matchedSample = getEnrichedSamples().find((s) => s.text.trim() === raw.trim());
    if (matchedSample) {
      state.activeSampleId = matchedSample.id;
      els.btnFillSampleReply.classList.remove("hidden");
    } else {
      els.btnFillSampleReply.classList.add("hidden");
    }

    els.emptyStatePanel.classList.add("hidden");
    els.summaryStrip.classList.remove("hidden");
    els.reviewWorkspace.classList.remove("hidden");

    updateWorkspaceCountsAndReadiness();
    syncWorkspaceTabsUI();
    renderOriginalWithHighlights();
    renderVersionTimeline(resolvedByTurn);
    renderVagueTerms();
    renderFindings();
    renderConflicts();
    renderEditableBrief();
    renderChecklist();
    renderQuestions();
    persistProjectsToStorage();

    if (isNewTurn) {
      if (conflicts.length > 0 && !state.expandAllPanels) {
        state.activeWsTab = "conflicts";
        syncWorkspaceTabsUI();
      } else if (state.resolvedKeys.size > 0 && !state.expandAllPanels) {
        state.activeWsTab = "brief";
        syncWorkspaceTabsUI();
      }
      els.summaryStrip.scrollIntoView({ behavior: "smooth", block: "nearest" });
      pulseElement(els.summaryStrip);
    }

    return true;
  }

  /* ---------------- Rendering ---------------- */
  function getSignoffBlockers() {
    const p1Questions = state.questions.filter((q) => q.included && q.priority === "P1");
    const tbcFields = state.editableBrief.filter((f) => f.isTBC);
    const highConflicts = state.conflicts.filter((c) => c.severity === "High Risk" || c.severity === "Scope Creep");
    return { p1Questions, tbcFields, highConflicts };
  }

  function updateWorkspaceCountsAndReadiness() {
    if (!state.analysis) return;

    const { confirmed, unclear, missing } = state.analysis.stats;
    const total = confirmed + unclear + missing;
    const pct = computeReadinessPercent(state.analysis.stats);

    els.readinessText.textContent = `${pct}% (${confirmed}/${total} confirmed)`;
    els.readinessBarFill.style.width = `${pct}%`;
    els.readinessBarFill.classList.toggle("is-ready", pct === 100);

    els.tabCountAudit.textContent = String(state.analysis.findings.length);
    els.tabCountConflicts.textContent = String(state.conflicts.length);

    const tbcCount = state.editableBrief.filter((f) => f.isTBC).length;
    els.tabCountTbc.textContent = tbcCount > 0 ? `${tbcCount} TBC` : "Ready";

    const activeQuestions = state.questions.filter((q) => q.included).length;
    els.tabCountQuestions.textContent = String(activeQuestions);

    const { p1Questions, tbcFields, highConflicts } = getSignoffBlockers();
    const blockerTotal = p1Questions.length + tbcFields.length + highConflicts.length;
    if (blockerTotal > 0) {
      els.signoffGatePill.textContent = `${blockerTotal} Open`;
      els.signoffGatePill.className = "gate-mini-pill has-blockers";
    } else {
      els.signoffGatePill.textContent = "Ready";
      els.signoffGatePill.className = "gate-mini-pill is-clear";
    }
  }

  function syncWorkspaceTabsUI() {
    els.wsTabs.forEach((tab) => {
      const isActive = !state.expandAllPanels && tab.dataset.wsTab === state.activeWsTab;
      tab.classList.toggle("active", isActive);
      tab.setAttribute("aria-selected", String(isActive));
    });

    if (state.expandAllPanels) {
      els.wsPanelAudit.classList.remove("hidden");
      els.wsPanelConflicts.classList.remove("hidden");
      els.wsPanelBrief.classList.remove("hidden");
      els.wsPanelQuestions.classList.remove("hidden");
      els.btnToggleAllPanels.textContent = "Tabbed View";
    } else {
      els.wsPanelAudit.classList.toggle("hidden", state.activeWsTab !== "audit");
      els.wsPanelConflicts.classList.toggle("hidden", state.activeWsTab !== "conflicts");
      els.wsPanelBrief.classList.toggle("hidden", state.activeWsTab !== "brief");
      els.wsPanelQuestions.classList.toggle("hidden", state.activeWsTab !== "questions");
      els.btnToggleAllPanels.textContent = "Expand All Sections";
    }
  }

  function renderOriginalWithHighlights() {
    if (!state.analysis) return;
    const text = state.analysis.originalText;
    const vagueTerms = state.analysis.vagueTerms;
    const active = state.activeHighlight;

    const ranges = [];
    vagueTerms.forEach((v) => {
      ranges.push({ start: v.start, end: v.end, type: "vague", title: `Vague (${v.category}): ${v.reason}` });
    });

    if (active && typeof active.start === "number" && typeof active.end === "number") {
      ranges.push({ start: active.start, end: active.end, type: "active", title: "Cited source phrase" });
    }

    const points = new Set([0, text.length]);
    ranges.forEach((r) => {
      if (r.start >= 0 && r.end <= text.length && r.start < r.end) {
        points.add(r.start);
        points.add(r.end);
      }
    });

    const sortedPoints = Array.from(points).sort((a, b) => a - b);
    let html = "";

    for (let i = 0; i < sortedPoints.length - 1; i++) {
      const segStart = sortedPoints[i];
      const segEnd = sortedPoints[i + 1];
      const slice = escapeHtml(text.slice(segStart, segEnd));

      const coveringActive = ranges.find((r) => r.type === "active" && r.start <= segStart && r.end >= segEnd);
      const coveringVague = ranges.find((r) => r.type === "vague" && r.start <= segStart && r.end >= segEnd);

      if (coveringActive) {
        html += `<mark class="active-cite-highlight" title="Cited phrase">${slice}</mark>`;
      } else if (coveringVague) {
        html += `<span class="vague-inline" title="${escapeHtml(coveringVague.title)}" data-start="${coveringVague.start}" data-end="${coveringVague.end}">${slice}</span>`;
      } else {
        html += slice;
      }
    }

    els.highlightedBox.innerHTML = html;
    els.btnClearHighlight.classList.toggle("hidden", !active);

    els.highlightedBox.querySelectorAll(".vague-inline").forEach((span) => {
      span.addEventListener("click", () => {
        setHighlight(Number(span.dataset.start), Number(span.dataset.end));
      });
    });
  }

  function setHighlight(start, end) {
    state.activeHighlight = { start, end };
    renderOriginalWithHighlights();
    const mark = els.highlightedBox.querySelector(".active-cite-highlight");
    if (mark) mark.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }

  function renderVersionTimeline() {
    const proj = getActiveProject();
    const currentVer = `v${proj.turns.length + 1}`;
    els.threadVersionPill.textContent = currentVer;
    els.threadHistoryList.innerHTML = "";

    const history = proj.versionHistory || [];
    if (history.length === 0) {
      els.threadHistoryList.innerHTML = `<p class="meta-text">v1 baseline active.</p>`;
      return;
    }

    history.forEach((entry, idx) => {
      const card = document.createElement("div");
      card.className = "version-card";

      const diffSummary =
        idx === 0
          ? `Baseline: ${entry.confirmed}/${entry.total} confirmed (${entry.readiness}% readiness)`
          : `Readiness ${entry.readinessBefore}% → ${entry.readiness}% (${entry.confirmedDelta >= 0 ? "+" : ""}${entry.confirmedDelta} confirmed)${
              entry.resolvedFields && entry.resolvedFields.length > 0
                ? ` · Resolved: ${entry.resolvedFields.join(", ")}`
                : ""
            }`;

      const removeBtnHtml =
        idx > 0
          ? `<button type="button" class="btn btn-ghost btn-xs" data-remove-turn="${idx - 1}" title="Remove this reply turn">Remove</button>`
          : "";

      card.innerHTML = `
        <div class="version-card-top">
          <div>
            <span class="version-tag">${escapeHtml(entry.version)}</span>
            <strong>${escapeHtml(entry.label)}</strong>
            <span class="meta-text">· ${escapeHtml(entry.timestamp || "")}</span>
          </div>
          ${removeBtnHtml}
        </div>
        <div class="version-diff-text">${escapeHtml(diffSummary)}</div>
      `;

      const rmBtn = card.querySelector("[data-remove-turn]");
      if (rmBtn) {
        rmBtn.addEventListener("click", () => {
          const turnIdx = Number(rmBtn.dataset.removeTurn);
          proj.turns.splice(turnIdx, 1);
          proj.versionHistory = proj.versionHistory.slice(0, turnIdx + 1);
          runFullProjectAudit({ preserveSavedEdits: false, isNewTurn: false });
          showToast("Reply turn removed and version history recalculated.");
        });
      }

      els.threadHistoryList.appendChild(card);
    });
  }

  function renderVagueTerms() {
    const vagueTerms = state.analysis.vagueTerms;
    els.vagueCountPill.textContent = String(vagueTerms.length);

    if (vagueTerms.length === 0) {
      els.vagueList.innerHTML = `<p class="meta-text">No subjective or open-ended qualifiers detected.</p>`;
      return;
    }

    els.vagueList.innerHTML = "";
    vagueTerms.forEach((v) => {
      const card = document.createElement("div");
      card.className = "vague-card";
      card.innerHTML = `
        <div class="vague-card-top">
          <span class="vague-term-pill">"${escapeHtml(v.quote)}"</span>
          <span class="vague-cat">${escapeHtml(v.category)}</span>
        </div>
        <div class="finding-note">${escapeHtml(v.reason)}</div>
      `;
      card.addEventListener("click", () => setHighlight(v.start, v.end));
      els.vagueList.appendChild(card);
    });
  }

  function renderFindings() {
    const allFindings = state.analysis.findings;
    const filtered =
      state.activeFilter === "All" ? allFindings : allFindings.filter((f) => f.status === state.activeFilter);

    els.findingsList.innerHTML = "";

    if (filtered.length === 0) {
      els.findingsList.innerHTML = `<p class="meta-text">No items match the "${escapeHtml(state.activeFilter)}" filter.</p>`;
      return;
    }

    filtered.forEach((item) => {
      const badgeClass =
        item.status === "Confirmed"
          ? "badge-confirmed"
          : item.status === "Unclear"
            ? "badge-unclear"
            : "badge-missing";

      const row = document.createElement("div");
      row.className = `finding-item status-${item.status}`;

      const quoteHtml = item.quote
        ? `<button type="button" class="quote-cite-btn" data-start="${item.start}" data-end="${item.end}" title="Highlight phrase in transcript">Quote: "${escapeHtml(item.quote)}"</button>`
        : `<span class="no-quote-tag">Not stated in thread — marked To be confirmed</span>`;

      row.innerHTML = `
        <div class="finding-top">
          <div class="finding-title-group">
            <span class="status-badge ${badgeClass}">${escapeHtml(item.status)}</span>
            <span class="finding-label">${escapeHtml(item.label)}</span>
          </div>
          <span class="finding-dim">${escapeHtml(item.dimension)}</span>
        </div>
        <p class="finding-note">${escapeHtml(item.note)}</p>
        ${quoteHtml}
      `;

      const citeBtn = row.querySelector(".quote-cite-btn");
      if (citeBtn) {
        citeBtn.addEventListener("click", () => {
          setHighlight(Number(citeBtn.dataset.start), Number(citeBtn.dataset.end));
        });
      }

      els.findingsList.appendChild(row);
    });
  }

  function renderConflicts() {
    els.conflictsList.innerHTML = "";
    if (state.conflicts.length === 0) {
      els.conflictsList.innerHTML = `
        <div class="finding-item status-Confirmed">
          <div class="finding-title-group">
            <span class="status-badge badge-confirmed">No Conflicts Detected</span>
            <span class="finding-label">Confirmed constraints are internally consistent</span>
          </div>
          <p class="finding-note">No direct clashes detected between features, deadlines, budgets, asset readiness, or multi-turn scope additions.</p>
        </div>
      `;
      return;
    }

    const proj = getActiveProject();
    state.conflicts.forEach((c) => {
      const alreadyAdded =
        (proj.addedConflictIds && proj.addedConflictIds.includes(c.id)) ||
        state.questions.some((q) => q.question.trim() === c.tradeOffQuestion.trim());

      const card = document.createElement("div");
      card.className = `conflict-card${c.type === "creep" ? " severity-creep" : ""}`;
      card.innerHTML = `
        <div class="finding-top">
          <div class="finding-title-group">
            <span class="status-badge ${c.type === "creep" ? "badge-unclear" : "badge-missing"}">${escapeHtml(c.severity)}</span>
            <span class="finding-label">${escapeHtml(c.title)}</span>
          </div>
          <button type="button" class="btn ${alreadyAdded ? "btn-ghost" : "btn-primary"} btn-xs" ${alreadyAdded ? "disabled" : ""}>
            ${alreadyAdded ? "✓ Trade-Off Question Added" : "+ Add Trade-Off Question"}
          </button>
        </div>
        <p class="finding-note">${escapeHtml(c.summary)}</p>
        <div class="conflict-quotes-grid">
          <div class="conflict-quote-pill"><strong>Constraint A:</strong> ${escapeHtml(c.quoteA)}</div>
          <div class="conflict-quote-pill"><strong>Constraint B:</strong> ${escapeHtml(c.quoteB)}</div>
        </div>
      `;

      const addBtn = card.querySelector("button");
      if (addBtn && !alreadyAdded) {
        addBtn.addEventListener("click", () => {
          state.questions.unshift({
            priority: "P1",
            topic: c.topic,
            question: c.tradeOffQuestion,
            included: true
          });
          proj.addedConflictIds = proj.addedConflictIds || [];
          proj.addedConflictIds.push(c.id);
          renderConflicts();
          renderQuestions();
          updateWorkspaceCountsAndReadiness();
          persistProjectsToStorage();
          showToast("Added P1 trade-off question to Client Questions!");
        });
      }

      els.conflictsList.appendChild(card);
    });
  }

  function syncOpenDecisionsFieldFromChecklist() {
    const openField = state.editableBrief.find((f) => f.key === "openDecisions");
    if (!openField) return;
    const unresolved = state.checklist
      .filter((c) => c.status !== "Confirmed")
      .map((c) => c.text.replace(/\s+—\s+To be confirmed.*$/, " [To be confirmed]"));
    openField.value = unresolved.length > 0 ? unresolved.join(" | ") : "All checklist items confirmed.";
    openField.isTBC = unresolved.length > 0;
    renderEditableBrief();
    updateWorkspaceCountsAndReadiness();
    persistProjectsToStorage();
  }

  function renderEditableBrief() {
    els.briefFields.innerHTML = "";
    state.editableBrief.forEach((field, idx) => {
      const wasResolved = state.resolvedKeys.has(field.key);
      const wrapper = document.createElement("div");
      wrapper.className = `brief-field-card${field.isTBC ? " is-tbc" : ""}${wasResolved ? " field-resolved-pulse" : ""}`;

      const header = document.createElement("div");
      header.className = "brief-field-header";

      const label = document.createElement("label");
      label.className = "brief-field-label";
      label.setAttribute("for", `brief-field-${field.key}`);
      label.textContent = field.label;

      const statusPill = document.createElement("span");
      statusPill.className = `status-badge ${field.isTBC ? "badge-unclear" : "badge-confirmed"}`;
      statusPill.textContent = field.isTBC ? "To be confirmed" : wasResolved ? "Resolved in Reply" : "Confirmed";

      header.appendChild(label);
      header.appendChild(statusPill);

      const textarea = document.createElement("textarea");
      textarea.id = `brief-field-${field.key}`;
      textarea.className = "brief-field-textarea";
      textarea.rows = 2;
      textarea.value = field.value;
      textarea.addEventListener("input", (e) => {
        state.editableBrief[idx].value = e.target.value;
        state.editableBrief[idx].isTBC = /to be confirmed/i.test(e.target.value);
        wrapper.classList.toggle("is-tbc", state.editableBrief[idx].isTBC);
        statusPill.className = `status-badge ${state.editableBrief[idx].isTBC ? "badge-unclear" : "badge-confirmed"}`;
        statusPill.textContent = state.editableBrief[idx].isTBC ? "To be confirmed" : "Confirmed";
        updateWorkspaceCountsAndReadiness();
        persistProjectsToStorage(false);
      });

      wrapper.appendChild(header);
      wrapper.appendChild(textarea);
      els.briefFields.appendChild(wrapper);
    });
  }

  function renderChecklist() {
    els.checklistItems.innerHTML = "";
    state.checklist.forEach((item, idx) => {
      const li = document.createElement("li");
      li.className = `checklist-row${item.checked ? " checked" : ""}`;

      const checkbox = document.createElement("input");
      checkbox.type = "checkbox";
      checkbox.checked = item.checked;
      checkbox.addEventListener("change", () => {
        state.checklist[idx].checked = checkbox.checked;
        li.classList.toggle("checked", checkbox.checked);
        persistProjectsToStorage(false);
      });

      const badgeClass =
        item.status === "Confirmed"
          ? "badge-confirmed"
          : item.auditStatus === "Missing"
            ? "badge-missing"
            : "badge-unclear";

      const badge = document.createElement("span");
      badge.className = `status-badge ${badgeClass}`;
      badge.textContent = item.status === "Confirmed" ? "Confirmed" : `${item.auditStatus || "Unclear"} · TBC`;

      const input = document.createElement("input");
      input.type = "text";
      input.className = "checklist-text-input";
      input.value = item.text;
      input.addEventListener("input", () => {
        state.checklist[idx].text = input.value;
        persistProjectsToStorage(false);
      });

      li.appendChild(checkbox);
      li.appendChild(badge);
      li.appendChild(input);

      if (item.status !== "Confirmed") {
        const confirmBtn = document.createElement("button");
        confirmBtn.type = "button";
        confirmBtn.className = "btn btn-ghost btn-xs";
        confirmBtn.textContent = "Mark Confirmed";
        confirmBtn.addEventListener("click", () => {
          state.checklist[idx].status = "Confirmed";
          state.checklist[idx].auditStatus = "Confirmed";
          state.checklist[idx].text = state.checklist[idx].text.replace(/\s+—\s+To be confirmed.*$/, " — Confirmed manually");
          renderChecklist();
          syncOpenDecisionsFieldFromChecklist();
          showToast("Checklist item marked Confirmed and synced.");
        });
        li.appendChild(confirmBtn);
      }

      const removeBtn = document.createElement("button");
      removeBtn.type = "button";
      removeBtn.className = "btn btn-ghost btn-xs";
      removeBtn.textContent = "Remove";
      removeBtn.addEventListener("click", () => {
        state.checklist.splice(idx, 1);
        renderChecklist();
        syncOpenDecisionsFieldFromChecklist();
      });

      li.appendChild(removeBtn);
      els.checklistItems.appendChild(li);
    });
  }

  function renderQuestions() {
    els.questionsList.innerHTML = "";
    if (state.questions.length === 0) {
      els.questionsList.innerHTML = `<p class="meta-text">No open clarification questions remaining—all core details are confirmed!</p>`;
      return;
    }

    state.questions.forEach((q, idx) => {
      const li = document.createElement("li");
      li.className = `question-row${q.included ? "" : " excluded"}`;

      const meta = document.createElement("div");
      meta.className = "question-meta";

      const prio = document.createElement("span");
      prio.className = `priority-tag priority-${q.priority}`;
      prio.textContent = `${q.priority} · ${q.topic}`;

      const toggleLabel = document.createElement("label");
      toggleLabel.style.fontSize = "0.78rem";
      toggleLabel.style.cursor = "pointer";
      toggleLabel.style.display = "inline-flex";
      toggleLabel.style.alignItems = "center";
      toggleLabel.style.gap = "5px";

      const includeCb = document.createElement("input");
      includeCb.type = "checkbox";
      includeCb.checked = q.included;
      includeCb.addEventListener("change", () => {
        state.questions[idx].included = includeCb.checked;
        li.classList.toggle("excluded", !includeCb.checked);
        updateWorkspaceCountsAndReadiness();
        persistProjectsToStorage(false);
      });

      toggleLabel.appendChild(includeCb);
      toggleLabel.appendChild(document.createTextNode("Include in copy"));

      meta.appendChild(prio);
      meta.appendChild(toggleLabel);

      const input = document.createElement("input");
      input.type = "text";
      input.className = "question-input";
      input.value = q.question;
      input.addEventListener("input", () => {
        state.questions[idx].question = input.value;
        persistProjectsToStorage(false);
      });

      li.appendChild(meta);
      li.appendChild(input);
      els.questionsList.appendChild(li);
    });
  }

  /* ---------------- Exports & Client Sign-Off Gate (Improvement 3) ---------------- */
  function formatClientQuestionsText() {
    const selected = state.questions.filter((q) => q.included && q.question.trim());
    if (selected.length === 0) return "No client questions selected.";
    const lines = [
      "Hi! Before we kick off, could you please clarify a few quick details so we stay aligned on scope and timeline?",
      ""
    ];
    selected.forEach((q, i) => {
      lines.push(`${i + 1}. [${q.priority}] ${q.question.trim()}`);
    });
    lines.push("", "Once confirmed, I will lock in the final project brief for sign-off.");
    return lines.join("\n");
  }

  function formatFullBriefMarkdown() {
    if (!state.analysis) return "";
    const proj = getActiveProject();
    const profileLabel = (DOMAIN_PROFILES[proj.profile] || DOMAIN_PROFILES.web).label;
    const version = `v${proj.turns.length + 1}`;

    const lines = [
      `# ${proj.title} — Project Brief (${version})`,
      `**Audit Profile:** ${profileLabel} | **Readiness:** ${els.readinessText.textContent}`,
      "",
      "## Client Thread Transcript",
      `> ${state.analysis.originalText.replace(/\n/g, "\n> ")}`,
      ""
    ];

    if (state.conflicts.length > 0) {
      lines.push("## Scope & Constraint Conflicts");
      state.conflicts.forEach((c) => {
        lines.push(`- **[${c.severity}] ${c.title}:** ${c.summary}`);
      });
      lines.push("");
    }

    lines.push("## Structured Brief");
    state.editableBrief.forEach((f) => {
      lines.push(`### ${f.label}`);
      lines.push(f.value.trim());
      lines.push("");
    });

    lines.push("## Deliverables & Scope Checklist");
    state.checklist.forEach((c) => {
      lines.push(`- [${c.checked ? "x" : " "}] **[${c.status}]** ${c.text.trim()}`);
    });
    lines.push("");

    lines.push("## Prioritised Client Clarification Questions");
    const selected = state.questions.filter((q) => q.included && q.question.trim());
    if (selected.length === 0) {
      lines.push("_All core project decisions confirmed._");
    } else {
      selected.forEach((q, idx) => {
        lines.push(`${idx + 1}. **[${q.priority} — ${q.topic}]** ${q.question.trim()}`);
      });
    }

    return lines.join("\n");
  }

  function buildSignoffDocumentText() {
    const proj = getActiveProject();
    const profileLabel = (DOMAIN_PROFILES[proj.profile] || DOMAIN_PROFILES.web).label;
    const version = `v${proj.turns.length + 1}`;
    const today = new Date().toLocaleDateString([], { year: "numeric", month: "short", day: "numeric" });

    const lines = [
      "============================================================",
      `CLIENT SCOPE SIGN-OFF DOCUMENT — ${proj.title.toUpperCase()}`,
      "============================================================",
      `Version: ${version}   |   Domain Profile: ${profileLabel}   |   Date: ${today}`,
      `Brief Readiness: ${els.readinessText.textContent}`,
      "",
      "1. CONFIRMED SCOPE & AGREED BRIEF"
    ];

    state.editableBrief.forEach((f) => {
      lines.push(`• ${f.label}: ${f.value.trim()}`);
    });

    lines.push("", "2. DELIVERABLES CHECKLIST");
    state.checklist.forEach((c) => {
      lines.push(`[${c.status === "Confirmed" ? "CONFIRMED" : "TO BE CONFIRMED"}] ${c.text.trim()}`);
    });

    if (state.conflicts.length > 0) {
      lines.push("", "3. FLAGGED CONSTRAINTS & SCOPE TRADE-OFFS");
      state.conflicts.forEach((c) => {
        lines.push(`• [${c.severity}] ${c.title}: ${c.summary}`);
      });
    }

    lines.push(
      "",
      "4. CLIENT APPROVAL & SIGN-OFF",
      "By signing or replying 'Approved' to this scope sheet, both parties confirm the deliverables and boundaries above. Any items marked 'To be confirmed' remain excluded until agreed in writing.",
      "",
      "Client Name / Role: ___________________________   Date: _______________"
    );

    return lines.join("\n");
  }

  function openSignoffGateModal() {
    if (!state.analysis) return;
    const { p1Questions, tbcFields, highConflicts } = getSignoffBlockers();
    const blockerTotal = p1Questions.length + tbcFields.length + highConflicts.length;

    els.signoffOverrideCheck.checked = false;

    if (blockerTotal > 0) {
      const reasons = [];
      if (p1Questions.length > 0) reasons.push(`${p1Questions.length} P1 blocker question(s)`);
      if (tbcFields.length > 0) reasons.push(`${tbcFields.length} "To be confirmed" brief section(s)`);
      if (highConflicts.length > 0) reasons.push(`${highConflicts.length} unresolved scope/constraint conflict(s)`);

      els.signoffGateBanner.className = "signoff-gate-banner is-blocked";
      els.signoffGateBanner.textContent = `Sign-Off Gate Warning: ${reasons.join(", ")} still open. Resolve them first or acknowledge below to export a conditional draft.`;
      els.signoffOverrideRow.classList.remove("hidden");
      els.btnCopySignoff.disabled = true;
      els.btnPrintSignoff.disabled = true;
    } else {
      els.signoffGateBanner.className = "signoff-gate-banner is-ready";
      els.signoffGateBanner.textContent = "✓ Sign-Off Gate Passed: Zero open P1 blockers, TBC fields, or high-risk conflicts.";
      els.signoffOverrideRow.classList.add("hidden");
      els.btnCopySignoff.disabled = false;
      els.btnPrintSignoff.disabled = false;
    }

    els.signoffPreviewBox.textContent = buildSignoffDocumentText();
    if (typeof els.signoffDialog.showModal === "function") {
      els.signoffDialog.showModal();
    }
  }

  function pulseElement(el) {
    if (!el) return;
    el.classList.remove("jump-highlight-pulse");
    void el.offsetWidth;
    el.classList.add("jump-highlight-pulse");
  }

  function applyAuditFilter(filterValue, { scroll = false } = {}) {
    state.activeFilter = filterValue;
    els.filterTabs.forEach((tab) => tab.classList.toggle("active", tab.dataset.filter === filterValue));
    els.statFilterButtons.forEach((btn) => btn.classList.toggle("is-active-filter", btn.dataset.statFilter === filterValue));
    renderFindings();

    if (scroll) {
      if (!state.expandAllPanels && state.activeWsTab !== "audit") {
        state.activeWsTab = "audit";
        syncWorkspaceTabsUI();
      }
      els.wsPanelAudit.scrollIntoView({ behavior: "smooth", block: "nearest" });
      pulseElement(els.wsPanelAudit);
    }
  }

  /* ---------------- Event Bindings ---------------- */
  function bindEvents() {
    els.projectTitleInput.addEventListener("input", () => persistProjectsToStorage(false));

    els.savedProjectsSelect.addEventListener("change", (e) => {
      switchToProject(e.target.value);
    });

    els.btnNewProject.addEventListener("click", () => {
      const nextNum = state.projects.length + 1;
      const newProj = createEmptyProject(`Client Scoping #${nextNum}`);
      state.projects.unshift(newProj);
      state.activeProjectId = newProj.id;
      switchToProject(newProj.id);
      persistProjectsToStorage();
      showToast(`Created "${newProj.title}"`);
    });

    els.btnSaveProject.addEventListener("click", () => {
      persistProjectsToStorage(true);
      showToast("Project workspace saved to browser storage.");
    });

    els.btnDeleteProject.addEventListener("click", () => {
      if (state.projects.length <= 1) {
        const only = getActiveProject();
        only.title = "Untitled Client Project";
        only.initialText = "";
        only.turns = [];
        only.versionHistory = [];
        only.addedConflictIds = [];
        switchToProject(only.id);
        persistProjectsToStorage();
        showToast("Workspace reset.");
        return;
      }
      state.projects = state.projects.filter((p) => p.id !== state.activeProjectId);
      state.activeProjectId = state.projects[0].id;
      switchToProject(state.activeProjectId);
      persistProjectsToStorage();
      showToast("Saved project deleted.");
    });

    els.profilePills.forEach((pill) => {
      pill.addEventListener("click", () => {
        const proj = getActiveProject();
        proj.profile = pill.dataset.profile;
        syncProfilePillsUI(proj.profile);
        if (state.analysis && els.requestInput.value.trim()) {
          runFullProjectAudit({ preserveSavedEdits: false, isNewTurn: false });
          showToast(`Switched audit profile to ${DOMAIN_PROFILES[proj.profile].label}`);
        } else {
          persistProjectsToStorage(false);
        }
      });
    });

    els.requestInput.addEventListener("input", () => {
      updateWordCounter();
      const matched = getEnrichedSamples().find((s) => s.text.trim() === els.requestInput.value.trim());
      state.activeSampleId = matched ? matched.id : null;
      updateActiveSampleChip();
    });

    els.btnAnalyze.addEventListener("click", () => {
      const proj = getActiveProject();
      proj.turns = [];
      proj.versionHistory = [];
      proj.addedConflictIds = [];
      els.replyInput.value = "";
      runFullProjectAudit({ preserveSavedEdits: false, isNewTurn: false });
    });

    els.btnReauditReply.addEventListener("click", () => {
      const replyText = els.replyInput.value.trim();
      if (!replyText) {
        showToast("Paste a client reply first to log a new version.");
        els.replyInput.focus();
        return;
      }
      if (!state.analysis) {
        showToast("Build the v1 brief first before logging a follow-up reply.");
        return;
      }

      const proj = getActiveProject();
      const isDuplicate = proj.turns.some((t) => t.text.trim().toLowerCase() === replyText.toLowerCase());
      if (isDuplicate) {
        showToast("This exact client reply was already logged in the thread.");
        return;
      }

      const prevStats = { ...state.analysis.stats };
      const prevTbcKeys = new Set(state.editableBrief.filter((f) => f.isTBC).map((f) => f.key));

      proj.turns.push({
        id: "turn-" + Date.now(),
        text: replyText,
        timestamp: nowTimeLabel()
      });

      els.replyInput.value = "";
      runFullProjectAudit({ preserveSavedEdits: false, isNewTurn: true, prevStats, prevTbcKeys });
      showToast(`Logged v${proj.turns.length + 1} reply and updated brief!`);
    });

    els.btnFillSampleReply.addEventListener("click", () => {
      const sample = getEnrichedSamples().find((s) => s.id === state.activeSampleId);
      if (!sample) return;
      const proj = getActiveProject();
      els.replyInput.value = proj.turns.length === 0 ? sample.v2Reply : sample.v3Reply;
      els.btnReauditReply.focus();
      showToast(
        proj.turns.length === 0
          ? "Loaded v2 sample reply — click 'Log Reply & Re-Audit' to see diff."
          : "Loaded v3 scope-creep sample reply — click 'Log Reply & Re-Audit' to test conflict detection."
      );
    });

    els.btnClearReply.addEventListener("click", () => {
      els.replyInput.value = "";
      if (els.replyLoopStatus) els.replyLoopStatus.classList.add("hidden");
    });

    els.btnClear.addEventListener("click", () => {
      const proj = getActiveProject();
      proj.turns = [];
      proj.versionHistory = [];
      proj.addedConflictIds = [];
      els.requestInput.value = "";
      els.replyInput.value = "";
      state.activeSampleId = null;
      updateActiveSampleChip();
      updateWordCounter();
      hideResultsWorkspace();
      persistProjectsToStorage();
    });

    els.btnClearHighlight.addEventListener("click", () => {
      state.activeHighlight = null;
      renderOriginalWithHighlights();
    });

    els.wsTabs.forEach((tab) => {
      tab.addEventListener("click", () => {
        state.expandAllPanels = false;
        state.activeWsTab = tab.dataset.wsTab;
        syncWorkspaceTabsUI();
      });
    });

    els.btnToggleAllPanels.addEventListener("click", () => {
      state.expandAllPanels = !state.expandAllPanels;
      syncWorkspaceTabsUI();
    });

    els.filterTabs.forEach((tab) => {
      tab.addEventListener("click", () => applyAuditFilter(tab.dataset.filter, { scroll: false }));
    });

    els.statFilterButtons.forEach((btn) => {
      btn.addEventListener("click", () => {
        if (state.analysis) applyAuditFilter(btn.dataset.statFilter, { scroll: true });
      });
    });

    els.btnStatConflicts.addEventListener("click", () => {
      if (!state.analysis) return;
      if (!state.expandAllPanels && state.activeWsTab !== "conflicts") {
        state.activeWsTab = "conflicts";
        syncWorkspaceTabsUI();
      }
      els.wsPanelConflicts.scrollIntoView({ behavior: "smooth", block: "nearest" });
      pulseElement(els.wsPanelConflicts);
    });

    els.btnStatVague.addEventListener("click", () => {
      if (!state.analysis || !els.vagueSection) return;
      els.vagueSection.scrollIntoView({ behavior: "smooth", block: "nearest" });
      pulseElement(els.vagueSection);
      if (state.analysis.vagueTerms.length > 0) {
        setHighlight(state.analysis.vagueTerms[0].start, state.analysis.vagueTerms[0].end);
      }
    });

    els.btnResetBrief.addEventListener("click", () => {
      if (!state.analysis) return;
      state.editableBrief = state.analysis.briefSections.map((b) => ({ ...b }));
      renderEditableBrief();
      updateWorkspaceCountsAndReadiness();
      persistProjectsToStorage();
      showToast("Draft brief reset to extracted values.");
    });

    els.addChecklistForm.addEventListener("submit", (e) => {
      e.preventDefault();
      const val = els.newChecklistInput.value.trim();
      if (!val) return;
      state.checklist.push({
        id: `chk-custom-${Date.now()}`,
        checked: false,
        auditStatus: "Missing",
        status: "To be confirmed",
        text: `${val} — To be confirmed`
      });
      els.newChecklistInput.value = "";
      renderChecklist();
      syncOpenDecisionsFieldFromChecklist();
    });

    const handleCopyQuestions = () => copyToClipboard(formatClientQuestionsText(), "Client questions copied!");
    const handleCopyBrief = () => copyToClipboard(formatFullBriefMarkdown(), "Full Markdown brief copied!");

    els.btnCopyQuestions.addEventListener("click", handleCopyQuestions);
    els.btnCopyQuestionsTop.addEventListener("click", handleCopyQuestions);
    els.btnCopyBrief.addEventListener("click", handleCopyBrief);
    els.btnCopyBriefTop.addEventListener("click", handleCopyBrief);

    els.btnDownloadMd.addEventListener("click", () => {
      if (!state.analysis) return;
      const proj = getActiveProject();
      const slug = proj.title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "") || "briefready-brief";
      const blob = new Blob([formatFullBriefMarkdown()], { type: "text/markdown;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${slug}-v${proj.turns.length + 1}.md`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      showToast("Exported Markdown brief.");
    });

    // Client Sign-Off Gate Modal
    els.btnOpenSignoff.addEventListener("click", openSignoffGateModal);
    els.btnCloseSignoff.addEventListener("click", () => els.signoffDialog.close());
    els.signoffDialog.addEventListener("click", (e) => {
      if (e.target === els.signoffDialog) els.signoffDialog.close();
    });
    els.signoffOverrideCheck.addEventListener("change", (e) => {
      els.btnCopySignoff.disabled = !e.target.checked;
      els.btnPrintSignoff.disabled = !e.target.checked;
    });
    els.btnCopySignoff.addEventListener("click", () => {
      copyToClipboard(els.signoffPreviewBox.textContent, "Client Sign-Off document copied!");
    });
    els.btnPrintSignoff.addEventListener("click", () => window.print());

    els.btnIntegrityModal.addEventListener("click", () => {
      if (typeof els.integrityDialog.showModal === "function") els.integrityDialog.showModal();
    });
    els.btnCloseModal.addEventListener("click", () => els.integrityDialog.close());
    els.integrityDialog.addEventListener("click", (e) => {
      if (e.target === els.integrityDialog) els.integrityDialog.close();
    });
  }

  initThemeToggle();
  renderSampleButtons();
  bindEvents();
  loadProjectsFromStorage();
  switchToProject(state.activeProjectId);
})();