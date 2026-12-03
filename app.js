/**
 * BriefReady — Interactive UI Controller
 * Manages input, phrase highlighting, inline editing, checklist state synchronization,
 * client follow-up reply re-audits, and clipboard/markdown exports.
 */
(function () {
  "use strict";

  const state = {
    analysis: null,
    activeSampleId: null,
    activeFilter: "All",
    activeHighlight: null, // { start, end }
    editableBrief: [],
    checklist: [],
    questions: []
  };

  // DOM References
  const els = {
    sampleButtons: document.getElementById("sample-buttons"),
    requestInput: document.getElementById("request-input"),
    inputMeta: document.getElementById("input-meta"),
    btnAnalyze: document.getElementById("btn-analyze"),
    btnClear: document.getElementById("btn-clear"),
    validationBanner: document.getElementById("validation-banner"),
    summaryStrip: document.getElementById("summary-strip"),
    statConfirmed: document.getElementById("stat-confirmed"),
    statUnclear: document.getElementById("stat-unclear"),
    statMissing: document.getElementById("stat-missing"),
    statVague: document.getElementById("stat-vague"),
    reviewWorkspace: document.getElementById("review-workspace"),
    highlightedBox: document.getElementById("highlighted-request-box"),
    btnClearHighlight: document.getElementById("btn-clear-highlight"),
    vagueList: document.getElementById("vague-list"),
    replyInput: document.getElementById("reply-input"),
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

  function renderSampleButtons() {
    const samples = window.BriefReadySamples || [];
    els.sampleButtons.innerHTML = "";
    samples.forEach((sample) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "sample-chip";
      btn.textContent = sample.label;
      btn.addEventListener("click", () => {
        state.activeSampleId = sample.id;
        els.requestInput.value = sample.text;
        els.replyInput.value = "";
        updateWordCounter();
        runAnalysis();
      });
      els.sampleButtons.appendChild(btn);
    });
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
    if (vagueTerms.length === 0) {
      els.vagueList.innerHTML = `<p class="meta-text">No common vague qualifiers detected in this message.</p>`;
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
      row.className = "finding-item";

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
  }

  function renderEditableBrief() {
    els.briefFields.innerHTML = "";
    state.editableBrief.forEach((field, idx) => {
      const wrapper = document.createElement("div");
      wrapper.className = `brief-field-card${field.isTBC ? " is-tbc" : ""}`;

      const label = document.createElement("label");
      label.className = "brief-field-label";
      label.setAttribute("for", `brief-field-${field.key}`);
      label.textContent = field.label;

      const textarea = document.createElement("textarea");
      textarea.id = `brief-field-${field.key}`;
      textarea.className = "brief-field-textarea";
      textarea.rows = 2;
      textarea.value = field.value;
      textarea.addEventListener("input", (e) => {
        state.editableBrief[idx].value = e.target.value;
        state.editableBrief[idx].isTBC = /to be confirmed/i.test(e.target.value);
        wrapper.classList.toggle("is-tbc", state.editableBrief[idx].isTBC);
      });

      wrapper.appendChild(label);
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

      // Distinct visual badge for Confirmed vs Unclear vs Missing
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

      // Allow user to promote an unresolved item to Confirmed after manual clarification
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

  function runAnalysis() {
    const raw = els.requestInput.value;
    const reply = els.replyInput.value;
    const result = window.BriefReadyAnalyzer.analyzeRequest(raw, reply);

    if (result.isEmpty) {
      els.validationBanner.textContent = "Please paste a project request (or select one of the sample requests above) before generating a brief.";
      els.validationBanner.classList.remove("hidden");
      return;
    }

    els.validationBanner.classList.add("hidden");
    state.analysis = result;
    state.activeHighlight = null;
    state.editableBrief = result.briefSections.map((b) => ({ ...b }));
    state.checklist = result.checklist.map((c) => ({ ...c }));
    state.questions = result.questions.map((q) => ({ ...q }));

    els.statConfirmed.textContent = result.stats.confirmed;
    els.statUnclear.textContent = result.stats.unclear;
    els.statMissing.textContent = result.stats.missing;
    els.statVague.textContent = result.stats.vagueCount;

    // Show "Load Sample Reply" button if an active sample matches the input text
    const matchedSample = (window.BriefReadySamples || []).find((s) => s.text.trim() === raw.trim());
    if (matchedSample && matchedSample.sampleReply) {
      state.activeSampleId = matchedSample.id;
      els.btnFillSampleReply.classList.remove("hidden");
    } else {
      els.btnFillSampleReply.classList.add("hidden");
    }

    els.summaryStrip.classList.remove("hidden");
    els.reviewWorkspace.classList.remove("hidden");

    renderOriginalWithHighlights();
    renderVagueTerms();
    renderFindings();
    renderEditableBrief();
    renderChecklist();
    renderQuestions();
  }

  function bindEvents() {
    els.requestInput.addEventListener("input", updateWordCounter);

    els.btnAnalyze.addEventListener("click", () => {
      els.replyInput.value = "";
      runAnalysis();
    });

    els.btnReauditReply.addEventListener("click", () => {
      if (!els.replyInput.value.trim()) {
        showToast("Paste a client reply first to re-audit.");
        return;
      }
      runAnalysis();
      showToast("Re-audited original request together with client reply!");
    });

    els.btnFillSampleReply.addEventListener("click", () => {
      const sample = (window.BriefReadySamples || []).find((s) => s.id === state.activeSampleId);
      if (sample && sample.sampleReply) {
        els.replyInput.value = sample.sampleReply;
        runAnalysis();
        showToast("Loaded sample client reply and re-audited brief!");
      }
    });

    els.btnClearReply.addEventListener("click", () => {
      els.replyInput.value = "";
      if (els.requestInput.value.trim()) {
        runAnalysis();
      }
    });

    els.btnClear.addEventListener("click", () => {
      els.requestInput.value = "";
      els.replyInput.value = "";
      state.activeSampleId = null;
      updateWordCounter();
      els.validationBanner.classList.add("hidden");
      els.summaryStrip.classList.add("hidden");
      els.reviewWorkspace.classList.add("hidden");
      state.analysis = null;
    });

    els.btnClearHighlight.addEventListener("click", () => {
      state.activeHighlight = null;
      renderOriginalWithHighlights();
    });

    els.filterTabs.forEach((tab) => {
      tab.addEventListener("click", () => {
        els.filterTabs.forEach((t) => t.classList.remove("active"));
        tab.classList.add("active");
        state.activeFilter = tab.dataset.filter;
        renderFindings();
      });
    });

    els.btnResetBrief.addEventListener("click", () => {
      if (!state.analysis) return;
      state.editableBrief = state.analysis.briefSections.map((b) => ({ ...b }));
      renderEditableBrief();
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

  renderSampleButtons();
  bindEvents();
  updateWordCounter();
})();
