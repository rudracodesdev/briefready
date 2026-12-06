/**
 * BriefReady — Interactive UI Controller
 * Manages input, sample showcase cards, tabbed & expanded workspace views,
 * phrase highlighting, readiness tracking, inline editing, checklist state sync,
 * client follow-up reply re-audits, and clipboard/markdown exports.
 */
(function () {
  "use strict";

  const state = {
    analysis: null,
    activeSampleId: null,
    activeFilter: "All",
    activeWsTab: "audit",
    expandAllPanels: false,
    activeHighlight: null, // { start, end }
    editableBrief: [],
    checklist: [],
    questions: [],
    resolvedKeys: new Set()
  };

  // DOM References
  const els = {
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
    statVague: document.getElementById("stat-vague"),
    statFilterButtons: document.querySelectorAll("[data-stat-filter]"),
    btnStatVague: document.getElementById("btn-stat-vague"),
    vagueSection: document.getElementById("vague-section"),
    readinessText: document.getElementById("readiness-text"),
    readinessBarFill: document.getElementById("readiness-bar-fill"),
    reviewWorkspace: document.getElementById("review-workspace"),
    wsTabs: document.querySelectorAll(".ws-tab"),
    btnToggleAllPanels: document.getElementById("btn-toggle-all-panels"),
    wsPanelAudit: document.getElementById("ws-panel-audit"),
    wsPanelBrief: document.getElementById("ws-panel-brief"),
    wsPanelQuestions: document.getElementById("ws-panel-questions"),
    tabCountAudit: document.getElementById("tab-count-audit"),
    tabCountTbc: document.getElementById("tab-count-tbc"),
    tabCountQuestions: document.getElementById("tab-count-questions"),
    highlightedBox: document.getElementById("highlighted-request-box"),
    btnClearHighlight: document.getElementById("btn-clear-highlight"),
    vagueCountPill: document.getElementById("vague-count-pill"),
    vagueList: document.getElementById("vague-list"),
    replyInput: document.getElementById("reply-input"),
    replyLoopStatus: document.getElementById("reply-loop-status"),
    btnFillSampleReply: document.getElementById("btn-fill-sample-reply"),
    btnClearReply: document.getElementById("btn-clear-reply"),
    btnReauditReply: document.getElementById("btn-reaudit-reply"),
    findingsList: document.getElementById("findings-list"),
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
    }, 2600);
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  async function copyToClipboard(text, successMsg) {
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(text);
        showToast(successMsg);
        return;
      }
    } catch (_) {
      // Fall back to textarea selection copy below
    }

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
      showToast("Could not access clipboard automatically. Please select and copy manually.");
    }
    document.body.removeChild(helper);
  }

  function updateWordCounter() {
    const val = els.requestInput.value.trim();
    const words = val ? val.split(/\s+/).filter(Boolean).length : 0;
    els.inputMeta.textContent = `${words} word${words === 1 ? "" : "s"} · ${els.requestInput.value.length} characters`;
  }

  function loadSampleById(sample) {
    state.activeSampleId = sample.id;
    els.requestInput.value = sample.text;
    els.replyInput.value = "";
    updateWordCounter();
    runAnalysis({ isReaudit: false });
  }

  function renderSampleButtons() {
    const samples = window.BriefReadySamples || [];
    els.sampleButtons.innerHTML = "";
    els.emptySampleCards.innerHTML = "";

    samples.forEach((sample) => {
      // Top bar chip
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "sample-chip";
      btn.textContent = sample.label;
      btn.addEventListener("click", () => loadSampleById(sample));
      els.sampleButtons.appendChild(btn);

      // Empty state scenario card
      const card = document.createElement("button");
      card.type = "button";
      card.className = "scenario-card";
      card.innerHTML = `
        <div>
          <h4 class="scenario-card-title">${escapeHtml(sample.label)}</h4>
          <p class="scenario-card-preview">${escapeHtml(sample.text)}</p>
        </div>
        <span class="scenario-card-cta">Run Audit on Sample →</span>
      `;
      card.addEventListener("click", () => loadSampleById(sample));
      els.emptySampleCards.appendChild(card);
    });
  }

  function syncWorkspaceTabsUI() {
    els.wsTabs.forEach((tab) => {
      const isActive = !state.expandAllPanels && tab.dataset.wsTab === state.activeWsTab;
      tab.classList.toggle("active", isActive);
      tab.setAttribute("aria-selected", String(isActive));
    });

    if (state.expandAllPanels) {
      els.wsPanelAudit.classList.remove("hidden");
      els.wsPanelBrief.classList.remove("hidden");
      els.wsPanelQuestions.classList.remove("hidden");
      els.btnToggleAllPanels.textContent = "Tabbed View";
    } else {
      els.wsPanelAudit.classList.toggle("hidden", state.activeWsTab !== "audit");
      els.wsPanelBrief.classList.toggle("hidden", state.activeWsTab !== "brief");
      els.wsPanelQuestions.classList.toggle("hidden", state.activeWsTab !== "questions");
      els.btnToggleAllPanels.textContent = "Expand All Sections";
    }
  }

  function updateWorkspaceCountsAndReadiness() {
    if (!state.analysis) return;

    const { confirmed, unclear, missing } = state.analysis.stats;
    const total = confirmed + unclear + missing;
    const pct = total > 0 ? Math.round((confirmed / total) * 100) : 0;

    els.readinessText.textContent = `${pct}% (${confirmed}/${total} confirmed)`;
    els.readinessBarFill.style.width = `${pct}%`;
    els.readinessBarFill.classList.toggle("is-ready", pct === 100);

    els.tabCountAudit.textContent = String(state.analysis.findings.length);

    const tbcCount = state.editableBrief.filter((f) => f.isTBC).length;
    els.tabCountTbc.textContent = tbcCount > 0 ? `${tbcCount} TBC` : "Ready";

    const activeQuestions = state.questions.filter((q) => q.included).length;
    els.tabCountQuestions.textContent = String(activeQuestions);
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
    if (mark) {
      mark.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }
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
      card.style.cursor = "pointer";
      card.addEventListener("click", () => setHighlight(v.start, v.end));
      els.vagueList.appendChild(card);
    });
  }

  function renderFindings() {
    const allFindings = state.analysis.findings;
    const filtered =
      state.activeFilter === "All"
        ? allFindings
        : allFindings.filter((f) => f.status === state.activeFilter);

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
        ? `<button type="button" class="quote-cite-btn" data-start="${item.start}" data-end="${item.end}" title="Highlight phrase in original request">Quote: "${escapeHtml(item.quote)}"</button>`
        : `<span class="no-quote-tag">Not stated in original request — marked To be confirmed</span>`;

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
      statusPill.textContent = field.isTBC
        ? "To be confirmed"
        : wasResolved
          ? "Resolved from Reply"
          : "Confirmed";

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
      checkbox.setAttribute("aria-label", `Mark "${item.text}" completed`);
      checkbox.addEventListener("change", () => {
        state.checklist[idx].checked = checkbox.checked;
        li.classList.toggle("checked", checkbox.checked);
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
      input.setAttribute("aria-label", "Edit checklist item");
      input.addEventListener("input", () => {
        state.checklist[idx].text = input.value;
      });

      li.appendChild(checkbox);
      li.appendChild(badge);
      li.appendChild(input);

      if (item.status !== "Confirmed") {
        const confirmBtn = document.createElement("button");
        confirmBtn.type = "button";
        confirmBtn.className = "btn btn-ghost btn-xs";
        confirmBtn.textContent = "Mark Confirmed";
        confirmBtn.title = "Promote this item to Confirmed and update brief";
        confirmBtn.addEventListener("click", () => {
          state.checklist[idx].status = "Confirmed";
          state.checklist[idx].auditStatus = "Confirmed";
          state.checklist[idx].text = state.checklist[idx].text.replace(/\s+—\s+To be confirmed.*$/, " — Confirmed manually");
          renderChecklist();
          syncOpenDecisionsFieldFromChecklist();
          showToast("Checklist item marked Confirmed and synced with brief.");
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

      const leftMeta = document.createElement("div");
      leftMeta.style.display = "flex";
      leftMeta.style.alignItems = "center";
      leftMeta.style.gap = "8px";

      const prio = document.createElement("span");
      prio.className = `priority-tag priority-${q.priority}`;
      prio.textContent = `${q.priority} · ${q.topic}`;

      leftMeta.appendChild(prio);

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
      });

      toggleLabel.appendChild(includeCb);
      toggleLabel.appendChild(document.createTextNode("Include in copy"));

      meta.appendChild(leftMeta);
      meta.appendChild(toggleLabel);

      const input = document.createElement("input");
      input.type = "text";
      input.className = "question-input";
      input.value = q.question;
      input.setAttribute("aria-label", `Question ${idx + 1}`);
      input.addEventListener("input", () => {
        state.questions[idx].question = input.value;
      });

      li.appendChild(meta);
      li.appendChild(input);
      els.questionsList.appendChild(li);
    });
  }

  function formatClientQuestionsText() {
    const selected = state.questions.filter((q) => q.included && q.question.trim());
    if (selected.length === 0) {
      return "No client questions selected.";
    }
    const lines = [
      "Hi! Before we kick off, could you please clarify a few quick details so we stay aligned on scope and timeline?",
      ""
    ];
    selected.forEach((q, i) => {
      lines.push(`${i + 1}. [${q.priority}] ${q.question.trim()}`);
    });
    lines.push("", "Once confirmed, I will lock in the final project brief and schedule.");
    return lines.join("\n");
  }

  function formatFullBriefMarkdown() {
    if (!state.analysis) return "";
    const lines = [
      "# Project Brief (Generated by BriefReady)",
      "",
      "## Original Client Request",
      `> ${state.analysis.originalText.replace(/\n/g, "\n> ")}`,
      "",
      "## Structured Brief"
    ];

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

  function computeReadinessPercent(stats) {
    const total = stats.confirmed + stats.unclear + stats.missing;
    return total > 0 ? Math.round((stats.confirmed / total) * 100) : 0;
  }

  function augmentAnalysisWithClientReply(result, combinedText, replyOffset) {
    const replySlice = combinedText.slice(replyOffset);
    if (!replySlice.trim()) return result;

    const rules = [
      {
        dimPattern: /deliverable|page|scope/i,
        briefPattern: /deliverable|page|scope|overview/i,
        questionPattern: /page|deliverable|scope|screen/i,
        regex: /(?:\b\d+\s+(?:pages?|screens?|sections?|views?)\b[^.!?\n]*|(?:home|about|services|pricing|contact|dashboard|portal|blog|store|checkout)(?:\s*,\s*(?:home|about|services|pricing|contact|dashboard|portal|blog|store|checkout))+[^.!?\n]*)/i,
        notePrefix: "Confirmed in client reply"
      },
      {
        dimPattern: /timeline|deadline|schedule|date/i,
        briefPattern: /timeline|deadline|schedule|launch/i,
        questionPattern: /timeline|deadline|launch|date|when/i,
        regex: /(?:(?:by|before|within|in|launch(?:\s+by)?|deadline(?:\s+is)?)\s+(?:\d{4}-\d{2}-\d{2}|(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s+\d{1,2}(?:,?\s+\d{4})?|\d+\s+(?:days?|weeks?|months?)|next\s+(?:week|month|friday|monday)|end\s+of\s+[a-z0-9\s]+)|\b\d{4}-\d{2}-\d{2}\b)/i,
        notePrefix: "Deadline confirmed in client reply"
      },
      {
        dimPattern: /budget|cost|price|constraint/i,
        briefPattern: /budget|constraint|assumption/i,
        questionPattern: /budget|cost|price|range/i,
        regex: /(?:(?:budget(?:\s+is|\s+of)?|around|up\s+to|max(?:imum)?)\s*)?(?:[$€£₹]\s?\d[\d,]*(?:\.\d+)?(?:\s?[kK])?|\b\d[\d,]*\s?(?:USD|EUR|GBP|INR)\b)/i,
        notePrefix: "Budget confirmed in client reply"
      },
      {
        dimPattern: /content|asset|copy|owner|responsibilit/i,
        briefPattern: /content|asset|responsibilit|owner/i,
        questionPattern: /content|copy|asset|logo|brand|image/i,
        regex: /(?:(?:we|client|i|our\s+team)\s+(?:will\s+)?(?:provide|supply|have|share|send)\s+(?:all\s+)?(?:the\s+)?(?:copy|text|content|images?|photos?|logo|branding|brand\s+guidelines|figma)[^.!?\n]*|(?:need|require)\s+copywriting[^.!?\n]*)/i,
        notePrefix: "Content/asset ownership confirmed in client reply"
      },
      {
        dimPattern: /feature|functional/i,
        briefPattern: /feature|functional/i,
        questionPattern: /feature|functional|integrat/i,
        regex: /(?:(?:need|include|must\s+have|require|want)\s+[^.!?\n]*(?:form|login|auth|payment|stripe|cms|booking|search|dashboard|analytics|seo|responsive|api)[^.!?\n]*)/i,
        notePrefix: "Functional scope confirmed in client reply"
      },
      {
        dimPattern: /design|style|visual|vague/i,
        briefPattern: /design|style|visual|overview/i,
        questionPattern: /design|style|reference|visual|look/i,
        regex: /(?:(?:style|design|look|aesthetic)\s+(?:like|similar\s+to|inspired\s+by)\s+[^.!?\n]+|(?:minimalist|dark\s+mode|light\s+mode|editorial|corporate)\s+(?:style|design|theme|look)[^.!?\n]*|https?:\/\/[^\s]+)/i,
        notePrefix: "Design direction confirmed in client reply"
      }
    ];

    rules.forEach((rule) => {
      const match = replySlice.match(rule.regex);
      if (!match) return;

      const quote = match[0].trim();
      const start = replyOffset + match.index;
      const end = start + quote.length;
      let matchedAny = false;

      result.findings.forEach((f) => {
        if (f.status !== "Confirmed" && (rule.dimPattern.test(f.dimension) || rule.dimPattern.test(f.label))) {
          f.status = "Confirmed";
          f.quote = quote;
          f.start = start;
          f.end = end;
          f.note = `${rule.notePrefix}: "${quote}".`;
          matchedAny = true;
        }
      });

      if (matchedAny) {
        result.briefSections.forEach((b) => {
          if (b.isTBC && (rule.briefPattern.test(b.key) || rule.briefPattern.test(b.label))) {
            b.value = `${quote} (Confirmed in client reply)`;
            b.isTBC = false;
          }
        });

        result.checklist.forEach((c) => {
          if (c.status !== "Confirmed" && rule.dimPattern.test(c.text)) {
            c.status = "Confirmed";
            c.auditStatus = "Confirmed";
            c.text = c.text.replace(/\s*—\s*To be confirmed.*$/i, "") + ` — Confirmed: "${quote}"`;
          }
        });

        result.questions = result.questions.filter(
          (q) => !(rule.questionPattern.test(q.topic) || rule.questionPattern.test(q.question))
        );
      }
    });

    result.stats.confirmed = result.findings.filter((f) => f.status === "Confirmed").length;
    result.stats.unclear = result.findings.filter((f) => f.status === "Unclear").length;
    result.stats.missing = result.findings.filter((f) => f.status === "Missing").length;
    return result;
  }

  function runAnalysis({ isReaudit = false } = {}) {
    const raw = els.requestInput.value;
    const reply = isReaudit ? els.replyInput.value : "";

    const baseResult = window.BriefReadyAnalyzer.analyzeRequest(raw, "");
    if (baseResult.isEmpty) {
      els.validationBanner.textContent =
        "Please paste a project request (or select one of the sample requests above) before generating a brief.";
      els.validationBanner.classList.remove("hidden");
      return;
    }

    els.validationBanner.classList.add("hidden");

    let result = baseResult;
    const trimmedRaw = raw.trim();
    const trimmedReply = reply.trim();

    if (isReaudit && trimmedReply) {
      const divider = "\n\n[Client Follow-Up Reply]\n";
      const combinedText = `${trimmedRaw}${divider}${trimmedReply}`;
      const replyOffset = trimmedRaw.length + divider.length;

      const mergedResult = window.BriefReadyAnalyzer.analyzeRequest(combinedText, "");
      mergedResult.originalText = combinedText;

      result = augmentAnalysisWithClientReply(
        {
          ...mergedResult,
          stats: { ...mergedResult.stats },
          findings: mergedResult.findings.map((f) => ({ ...f })),
          briefSections: mergedResult.briefSections.map((b) => ({ ...b })),
          checklist: mergedResult.checklist.map((c) => ({ ...c })),
          questions: mergedResult.questions.map((q) => ({ ...q })),
          vagueTerms: mergedResult.vagueTerms.map((v) => ({ ...v }))
        },
        combinedText,
        replyOffset
      );
    }

    const prevConfirmed = baseResult.stats.confirmed;
    const prevReadiness = computeReadinessPercent(baseResult.stats);
    const prevTbcKeys = new Set(baseResult.briefSections.filter((f) => f.isTBC).map((f) => f.key));
    const prevQuestionCount = baseResult.questions.length;

    state.analysis = result;
    state.activeHighlight = null;
    state.editableBrief = result.briefSections.map((b) => ({ ...b }));
    state.checklist = result.checklist.map((c) => ({ ...c }));
    state.questions = result.questions.map((q) => ({ ...q }));

    state.resolvedKeys = new Set();
    if (isReaudit && trimmedReply) {
      state.editableBrief.forEach((b) => {
        if (prevTbcKeys.has(b.key) && !b.isTBC) {
          state.resolvedKeys.add(b.key);
        }
      });

      const newConfirmed = result.stats.confirmed;
      const newReadiness = computeReadinessPercent(result.stats);
      const resolvedCount = state.resolvedKeys.size;
      const closedQuestions = Math.max(0, prevQuestionCount - result.questions.length);

      const summaryText =
        resolvedCount > 0 || newConfirmed > prevConfirmed
          ? `2-Way Loop Updated: Confirmed ${prevConfirmed} → ${newConfirmed} · Readiness ${prevReadiness}% → ${newReadiness}% · ${resolvedCount} brief section${resolvedCount === 1 ? "" : "s"} resolved${closedQuestions > 0 ? ` · ${closedQuestions} question${closedQuestions === 1 ? "" : "s"} answered` : ""}.`
          : `Client reply merged into Source Evidence (Confirmed: ${newConfirmed} · Readiness: ${newReadiness}%). Tip: include specific details like page count, deadline, budget, or content owner to auto-resolve TBC fields.`;

      els.reauditBanner.textContent = summaryText;
      els.reauditBanner.classList.remove("hidden");

      if (els.replyLoopStatus) {
        els.replyLoopStatus.textContent = `✓ ${summaryText}`;
        els.replyLoopStatus.classList.remove("hidden");
      }
    } else {
      els.reauditBanner.classList.add("hidden");
      if (els.replyLoopStatus) {
        els.replyLoopStatus.classList.add("hidden");
      }
    }

    els.statConfirmed.textContent = result.stats.confirmed;
    els.statUnclear.textContent = result.stats.unclear;
    els.statMissing.textContent = result.stats.missing;
    els.statVague.textContent = result.stats.vagueCount;

    const matchedSample = (window.BriefReadySamples || []).find((s) => s.text.trim() === trimmedRaw);
    if (matchedSample && matchedSample.sampleReply) {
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
    renderVagueTerms();
    renderFindings();
    renderEditableBrief();
    renderChecklist();
    renderQuestions();

    if (isReaudit && trimmedReply) {
      if (state.resolvedKeys.size > 0 && !state.expandAllPanels) {
        state.activeWsTab = "brief";
        syncWorkspaceTabsUI();
      }
      els.summaryStrip.scrollIntoView({ behavior: "smooth", block: "nearest" });
      pulseElement(els.summaryStrip);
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

    els.filterTabs.forEach((tab) => {
      tab.classList.toggle("active", tab.dataset.filter === filterValue);
    });

    els.statFilterButtons.forEach((btn) => {
      btn.classList.toggle("is-active-filter", btn.dataset.statFilter === filterValue);
    });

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

  function bindEvents() {
    els.requestInput.addEventListener("input", () => {
      updateWordCounter();
      const matched = (window.BriefReadySamples || []).find(
        (s) => s.text.trim() === els.requestInput.value.trim()
      );
      state.activeSampleId = matched ? matched.id : null;
      updateActiveSampleChip();
    });

    els.btnAnalyze.addEventListener("click", () => {
      els.replyInput.value = "";
      runAnalysis({ isReaudit: false });
    });

    els.btnReauditReply.addEventListener("click", () => {
      if (!els.replyInput.value.trim()) {
        showToast("Paste a client reply first to re-audit.");
        els.replyInput.focus();
        return;
      }
      runAnalysis({ isReaudit: true });
      showToast("Re-audited request with client follow-up reply!");
    });

    els.btnFillSampleReply.addEventListener("click", () => {
      const sample = (window.BriefReadySamples || []).find((s) => s.id === state.activeSampleId);
      if (sample && sample.sampleReply) {
        els.replyInput.value = sample.sampleReply;
        els.btnReauditReply.focus();
        showToast("Sample reply pasted — click Re-Audit with Reply to update results.");
      }
    });

    els.btnClearReply.addEventListener("click", () => {
      els.replyInput.value = "";
      if (els.requestInput.value.trim() && state.analysis) {
        runAnalysis({ isReaudit: false });
        showToast("Follow-up reply cleared — reverted to initial request audit.");
      } else {
        if (els.replyLoopStatus) els.replyLoopStatus.classList.add("hidden");
        showToast("Follow-up reply cleared.");
      }
    });

    els.btnClear.addEventListener("click", () => {
      els.requestInput.value = "";
      els.replyInput.value = "";
      state.activeSampleId = null;
      updateActiveSampleChip();
      updateWordCounter();
      hideResultsWorkspace();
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
      tab.addEventListener("click", () => {
        applyAuditFilter(tab.dataset.filter, { scroll: false });
      });
    });

    els.statFilterButtons.forEach((btn) => {
      btn.addEventListener("click", () => {
        if (!state.analysis) return;
        applyAuditFilter(btn.dataset.statFilter, { scroll: true });
      });
    });

    if (els.btnStatVague) {
      els.btnStatVague.addEventListener("click", () => {
        if (!state.analysis || !els.vagueSection) return;
        els.vagueSection.scrollIntoView({ behavior: "smooth", block: "nearest" });
        pulseElement(els.vagueSection);
        if (state.analysis.vagueTerms.length > 0) {
          const first = state.analysis.vagueTerms[0];
          setHighlight(first.start, first.end);
        }
      });
    }

    els.btnResetBrief.addEventListener("click", () => {
      if (!state.analysis) return;
      state.editableBrief = state.analysis.briefSections.map((b) => ({ ...b }));
      renderEditableBrief();
      updateWorkspaceCountsAndReadiness();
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

    const handleCopyQuestions = () => {
      copyToClipboard(formatClientQuestionsText(), "Client questions copied to clipboard!");
    };

    const handleCopyBrief = () => {
      copyToClipboard(formatFullBriefMarkdown(), "Editable brief & checklist copied to clipboard!");
    };

    els.btnCopyQuestions.addEventListener("click", handleCopyQuestions);
    els.btnCopyQuestionsTop.addEventListener("click", handleCopyQuestions);
    els.btnCopyBrief.addEventListener("click", handleCopyBrief);
    els.btnCopyBriefTop.addEventListener("click", handleCopyBrief);

    els.btnDownloadMd.addEventListener("click", () => {
      if (!state.analysis) return;
      const md = formatFullBriefMarkdown();
      const blob = new Blob([md], { type: "text/markdown;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "briefready-project-brief.md";
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      showToast("Downloaded briefready-project-brief.md");
    });

    els.btnIntegrityModal.addEventListener("click", () => {
      if (typeof els.integrityDialog.showModal === "function") {
        els.integrityDialog.showModal();
      }
    });

    els.btnCloseModal.addEventListener("click", () => {
      els.integrityDialog.close();
    });

    els.integrityDialog.addEventListener("click", (e) => {
      if (e.target === els.integrityDialog) {
        els.integrityDialog.close();
      }
    });
  }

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
      btn.setAttribute("aria-pressed", String(theme === "dark"));
    }

    let initial = "light";
    try {
      const saved = localStorage.getItem("briefready-theme");
      if (saved === "dark" || saved === "light") {
        initial = saved;
      } else if (window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches) {
        initial = "dark";
      }
    } catch (_) {}

    applyTheme(initial);

    btn.addEventListener("click", () => {
      const current = document.documentElement.getAttribute("data-theme") === "dark" ? "dark" : "light";
      applyTheme(current === "dark" ? "light" : "dark");
    });
  }

  initThemeToggle();
  renderSampleButtons();
  bindEvents();
  updateWordCounter();
})();
