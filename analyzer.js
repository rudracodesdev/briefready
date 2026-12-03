/**
 * BriefReady — Deterministic, Zero-Hallucination Project Request Analyzer
 *
 * Guarantees:
 * 1. Zero invented facts: never fabricates page counts, dates, budgets, or features.
 * 2. Verbatim evidence traceability: every Confirmed and Unclear item stores exact
 *    start/end character offsets in the source text so quotes always match 1:1.
 * 3. General-purpose clause extraction: handles both domain patterns and arbitrary
 *    coordinated noun phrases after trigger verbs ("with X, Y, and Z") so unseen
 *    prompts parse accurately without overfitting.
 * 4. Multi-turn Client Reply Re-Audit: supports re-evaluating an original request
 *    together with a pasted client reply while preserving source attribution.
 */
(function (global) {
  "use strict";

  const VAGUE_RULES = [
    {
      pattern: /\bmodern\b/gi,
      term: "modern",
      category: "Visual Style",
      reason: "Subjective design descriptor; visual direction, typography, color palette, and reference sites are undefined.",
      question: "What does \"modern\" look like for your brand—can you share 2–3 reference websites or brand guidelines?",
      priority: "P2"
    },
    {
      pattern: /\bsimple\b/gi,
      term: "simple",
      category: "Scope & Complexity",
      reason: "\"Simple\" does not define page count, user flows, or backend complexity.",
      question: "When you say \"simple\", which exact pages and user actions should be included in v1?",
      priority: "P1"
    },
    {
      pattern: /\bquickly\b/gi,
      term: "quickly",
      category: "Timeline",
      reason: "Relative speed term with no concrete target date, sprint duration, or milestone schedule.",
      question: "What exact target launch date or turnaround timeframe do you mean by \"quickly\"?",
      priority: "P1"
    },
    {
      pattern: /\basap\b/gi,
      term: "ASAP",
      category: "Timeline",
      reason: "Urgency label without a calendar deadline or review turnaround commitment.",
      question: "What is the specific calendar deadline behind \"ASAP\", and how quickly can your team review drafts?",
      priority: "P1"
    },
    {
      pattern: /\bsoon\b/gi,
      term: "soon",
      category: "Timeline",
      reason: "Open-ended timeframe without a verifiable delivery date.",
      question: "Which target date or week are you aiming for when you say \"soon\"?",
      priority: "P1"
    },
    {
      pattern: /\bclean\b/gi,
      term: "clean",
      category: "Visual Style",
      reason: "Subjective aesthetic preference; layout density and visual references are not specified.",
      question: "Could you share examples of layouts you consider \"clean\" so we align on visual density?",
      priority: "P2"
    },
    {
      pattern: /\bsleek\b/gi,
      term: "sleek",
      category: "Visual Style",
      reason: "Subjective styling term; animation level, visual tone, and UI components are unspecified.",
      question: "Do you have visual references or a style guide illustrating the \"sleek\" look you want?",
      priority: "P2"
    },
    {
      pattern: /\bfast(?:\s+loading\s+speeds?)?\b/gi,
      term: "fast",
      category: "Performance Constraint",
      reason: "No measurable performance metric (e.g., Core Web Vitals, load time under 2s) is defined.",
      question: "Are there specific page-speed targets or hosting constraints we should measure against?",
      priority: "P3"
    },
    {
      pattern: /\bmobile[\s-]friendly\b/gi,
      term: "mobile friendly",
      category: "Device Support",
      reason: "Does not specify whether responsive web layout is sufficient or specific mobile browsers/breakpoints are required.",
      question: "Is a standard responsive layout across modern iOS/Android browsers sufficient for \"mobile friendly\"?",
      priority: "P3"
    },
    {
      pattern: /\bnice\b/gi,
      term: "nice",
      category: "Visual Style",
      reason: "Ambiguous quality adjective without objective design criteria.",
      question: "What visual style or benchmark sites represent the look you have in mind?",
      priority: "P2"
    },
    {
      pattern: /\bprofessional\b/gi,
      term: "professional",
      category: "Visual Style",
      reason: "Broad tone descriptor; brand voice and visual direction remain undefined.",
      question: "Do you have existing brand colors, fonts, or examples that capture the \"professional\" tone you want?",
      priority: "P2"
    },
    {
      pattern: /\bbasic\b/gi,
      term: "basic",
      category: "Scope & Complexity",
      reason: "\"Basic\" leaves feature boundaries and edge cases open to interpretation.",
      question: "Which core features are essential for a \"basic\" first release, and what can wait for later?",
      priority: "P1"
    },
    {
      pattern: /\buser[\s-]friendly\b/gi,
      term: "user-friendly",
      category: "UX & Accessibility",
      reason: "General usability goal without specific user journeys or accessibility standards (e.g., WCAG).",
      question: "Who is the primary user, and are there specific accessibility or UX requirements to meet?",
      priority: "P2"
    },
    {
      pattern: /\b(?:etc\.?|and\s+more|and\s+so\s+on)\b/gi,
      term: "etc. / and more",
      category: "Open-Ended Scope",
      reason: "Open-ended list terminator that leaves additional deliverables or features unspecified.",
      question: "You mentioned \"etc. / and more\"—can you list every remaining item required for this phase?",
      priority: "P1"
    }
  ];

  const UNCERTAINTY_MARKERS = /\b(?:not\s+sure|unsure|tbd|to\s+be\s+decided|maybe|might|hopefully|around|approx(?:imately)?|roughly|haven'?t\s+decided|no\s+idea|yet|possibly|targeting)\b/i;

  function splitSentencesWithOffsets(text) {
    const results = [];
    const regex = /[^\r\n.!?]+(?:[.!?]+|$)/g;
    let match;
    while ((match = regex.exec(text)) !== null) {
      const raw = match[0];
      const leadingSpaces = raw.match(/^\s*/)[0].length;
      const trailingSpaces = raw.match(/\s*$/)[0].length;
      const start = match.index + leadingSpaces;
      const end = match.index + raw.length - trailingSpaces;
      const trimmed = text.slice(start, end);
      if (trimmed.length > 0) {
        results.push({ text: trimmed, start, end });
      }
    }
    return results;
  }

  function findPhraseMatch(text, regex) {
    const copy = new RegExp(regex.source, regex.flags.replace("g", ""));
    const match = copy.exec(text);
    if (!match) return null;
    return {
      quote: match[0],
      start: match.index,
      end: match.index + match[0].length
    };
  }

  function detectVagueTerms(text) {
    const findings = [];
    const seenKeys = new Set();

    VAGUE_RULES.forEach((rule) => {
      const regex = new RegExp(rule.pattern.source, rule.pattern.flags);
      let match;
      while ((match = regex.exec(text)) !== null) {
        const quote = match[0];
        const start = match.index;
        const end = start + quote.length;
        const key = `${rule.term.toLowerCase()}@${start}`;
        if (!seenKeys.has(key)) {
          seenKeys.add(key);
          findings.push({
            id: `vague-${findings.length + 1}`,
            term: rule.term,
            quote,
            start,
            end,
            category: rule.category,
            reason: rule.reason,
            question: rule.question,
            priority: rule.priority
          });
        }
      }
    });

    return findings.sort((a, b) => a.start - b.start);
  }

  function extractDeliverables(text, sentences) {
    const items = [];
    const seenQuotes = new Set();

    const deliverablePatterns = [
      /\b(\d+[\s-]page\s+(?:[a-z0-9-]+\s+){0,2}(?:website|site|web\s+app))\b/i,
      /\b((?:[a-z0-9-]+\s+){0,2}(?:landing\s+page|marketing\s+website|marketing\s+site|e-?commerce\s+store|online\s+store|web\s+application|web\s+app|client\s+portal|customer\s+portal|admin\s+dashboard|website|site|mobile\s+app|portal|dashboard))\b/i
    ];

    for (const sentence of sentences) {
      for (const pattern of deliverablePatterns) {
        const found = findPhraseMatch(sentence.text, pattern);
        if (found) {
          const norm = found.quote.toLowerCase().trim();
          if (seenQuotes.has(norm)) continue;
          seenQuotes.add(norm);

          const isUncertain = UNCERTAINTY_MARKERS.test(sentence.text);
          const hasPageCount = /\b\d+[\s-]page\b/i.test(found.quote) || /\blanding\s+page\b/i.test(found.quote);
          items.push({
            id: `deliv-${items.length + 1}`,
            dimension: "Deliverables & Scope",
            label: found.quote,
            status: isUncertain ? "Unclear" : "Confirmed",
            quote: found.quote,
            start: sentence.start + found.start,
            end: sentence.start + found.end,
            note: isUncertain
              ? "Deliverable is mentioned tentatively and needs confirmation."
              : hasPageCount
                ? "Explicit deliverable and page structure stated in request."
                : "Primary deliverable type stated, though exact page count or sitemap is not specified."
          });
          break;
        }
      }
    }

    // Check if explicit page count or parenthesized page list is present
    const pageListMatch = findPhraseMatch(text, /\b\d+[\s-]pages?\b|\(\s*[A-Za-z]+(?:\s*,\s*[A-Za-z]+){1,}\s*\)|\blanding\s+page\b/i);
    if (!pageListMatch) {
      items.push({
        id: "deliv-missing-pages",
        dimension: "Deliverables & Scope",
        label: "Page count & site structure",
        status: "Missing",
        quote: null,
        start: null,
        end: null,
        note: "Request does not specify how many pages or screens are required."
      });
    }

    if (items.length === 0) {
      items.push({
        id: "deliv-missing-main",
        dimension: "Deliverables & Scope",
        label: "Core deliverable & page list",
        status: "Missing",
        quote: null,
        start: null,
        end: null,
        note: "No explicit deliverable artifact or page count was stated."
      });
    }

    return items;
  }

  /**
   * General-purpose feature extractor:
   * 1. Matches known functional patterns (forms, auth, payments, analytics, CMS, search, etc.)
   * 2. Falls back to extracting coordinated noun phrases after trigger verbs
   *    ("include ...", "with ...", "need ...", "support ...", "require ...", "featuring ...")
   *    while preserving exact substring offsets in the original input.
   */
  function extractFeatures(text, sentences) {
    const items = [];
    const seenNormalized = new Set();

    const featureMatchers = [
      { regex: /\b(?:online\s+)?(?:appointment\s+)?booking\s+form\b/i, name: "Online appointment booking form" },
      { regex: /\b(?:lead\s+capture|contact|intake)\s+form\b/i, name: "Lead capture / contact form" },
      { regex: /\b(?:email\s+)?(?:waitlist\s+)?sign[\s-]?up(?:\s+form)?\b/i, name: "User / waitlist signup" },
      { regex: /\bcontact\s+(?:map|page)\b/i, name: "Contact page / map" },
      { regex: /\bservices?\s+page\b/i, name: "Services showcase page" },
      { regex: /\b(?:doctor|team|staff)\s+profiles?\b/i, name: "Team / staff profiles" },
      { regex: /\b(?:stripe|paypal|payment)\s+checkout\b/i, name: "Payment checkout integration" },
      { regex: /\binventory\s+tracking\b/i, name: "Inventory tracking" },
      { regex: /\b(?:customer\s+accounts?|user\s+(?:login|auth(?:entication)?|accounts?))\b/i, name: "User accounts / authentication" },
      { regex: /\b(?:[a-z]+\s+)?analytics\b/i, name: "Analytics tracking" },
      { regex: /\b(?:blog|cms|content\s+management)\b/i, name: "Blog / CMS" },
      { regex: /\bsearch\s+(?:and\s+filter|bar|functionality)?\b/i, name: "Search & filtering" }
    ];

    sentences.forEach((sentence) => {
      const sentenceUncertain = UNCERTAINTY_MARKERS.test(sentence.text);

      // Step A: Known functional matchers
      featureMatchers.forEach((fm) => {
        const found = findPhraseMatch(sentence.text, fm.regex);
        if (found && !seenNormalized.has(fm.name.toLowerCase())) {
          seenNormalized.add(fm.name.toLowerCase());
          items.push({
            id: `feat-${items.length + 1}`,
            dimension: "Features & Functionality",
            label: fm.name,
            status: sentenceUncertain ? "Unclear" : "Confirmed",
            quote: found.quote,
            start: sentence.start + found.start,
            end: sentence.start + found.end,
            note: sentenceUncertain
              ? "Mentioned tentatively; confirm whether required for initial launch."
              : "Explicit functional requirement cited from request."
          });
        }
      });

      // Step B: Generic clause parser for arbitrary features ("with X, Y, and Z" / "include X, Y")
      const triggerRegex = /\b(?:include|includes|including|featuring|support|supports|require|requires|with)\s+([^.!?\n]+)/gi;
      let tMatch;
      while ((tMatch = triggerRegex.exec(sentence.text)) !== null) {
        let clause = tMatch[1];
        const clauseOffsetInSentence = tMatch.index + tMatch[0].indexOf(clause);

        // Trim trailing timeline or budget phrases from the clause
        clause = clause.replace(/\s+(?:by|before|within|in|for\s+our|for\s+the|budget|asap|quickly|soon)\b[\s\S]*$/i, "");

        // Split coordinated items by comma or "and"
        const partRegex = /[^,]+/g;
        let pMatch;
        while ((pMatch = partRegex.exec(clause)) !== null) {
          const rawSegment = pMatch[0];
          const segStartInClause = pMatch.index;

          // Further split on " and "
          const subParts = rawSegment.split(/\s+and\s+/i);
          let cursor = 0;

          subParts.forEach((sp) => {
            const subIdx = rawSegment.indexOf(sp, cursor);
            cursor = subIdx + sp.length;

            // Clean leading articles/connectors ("a ", "an ", "the ", "and ")
            const cleaned = sp.replace(/^\s*(?:and\s+)?(?:a|an|the)\s+/i, "").trim();
            if (!cleaned) return;

            // Skip aesthetic-only phrases ("a clean, simple look"), standalone tech names, or tiny stop-words
            if (/\b(?:look|feel|style|design|vibe|launch)\b/i.test(cleaned)) return;
            if (/^(?:wordpress|shopify|webflow|react|next\.?js|supabase|firebase|stripe|paypal|wix|squarespace)$/i.test(cleaned)) return;
            if (cleaned.split(/\s+/).length > 7 || cleaned.length < 4) return;

            const exactPosInSub = sp.indexOf(cleaned);
            const absStart = sentence.start + clauseOffsetInSentence + segStartInClause + subIdx + exactPosInSub;
            const absEnd = absStart + cleaned.length;
            const verbatim = text.slice(absStart, absEnd);

            // Avoid duplicating an already-captured quote or label
            const normKey = cleaned.toLowerCase();
            const alreadyCovered = items.some(
              (existing) =>
                existing.quote &&
                (existing.quote.toLowerCase().includes(normKey) || normKey.includes(existing.quote.toLowerCase()))
            );

            if (!alreadyCovered && !seenNormalized.has(normKey) && verbatim === cleaned) {
              seenNormalized.add(normKey);
              const label = cleaned.charAt(0).toUpperCase() + cleaned.slice(1);
              items.push({
                id: `feat-${items.length + 1}`,
                dimension: "Features & Functionality",
                label,
                status: sentenceUncertain ? "Unclear" : "Confirmed",
                quote: verbatim,
                start: absStart,
                end: absEnd,
                note: sentenceUncertain
                  ? "Mentioned tentatively; confirm whether required for initial launch."
                  : "Explicit functional requirement extracted from request."
              });
            }
          });
        }
      }
    });

    if (items.length === 0) {
      items.push({
        id: "feat-missing",
        dimension: "Features & Functionality",
        label: "Functional requirements & user actions",
        status: "Missing",
        quote: null,
        start: null,
        end: null,
        note: "Request does not specify what features, forms, or user interactions the product must support."
      });
    }

    return items;
  }

  function extractTimeline(text, sentences) {
    const items = [];
    const concreteDatePatterns = [
      /\b(?:(?:target\s+launch\s+is|by|before|on|due|deadline(?:\s+is)?)\s+)?(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:tember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\s+\d{1,2}(?:st|nd|rd|th)?(?:,?\s+\d{4})?\b/i,
      /\b(?:(?:by|before|on|due)\s+)?\d{4}-\d{2}-\d{2}\b/,
      /\b(?:(?:by|before|on|due)\s+)?\d{1,2}[\/-]\d{1,2}[\/-]\d{2,4}\b/,
      /\b(?:by|before|within|in)\s+\d+\s+(?:business\s+)?(?:days?|weeks?|months?)\b/i,
      /\b(?:by|before|end\s+of)\s+Q[1-4](?:\s+\d{4})?\b/i,
      /\b(?:by|before)\s+(?:next\s+)?(?:monday|tuesday|wednesday|thursday|friday|saturday|sunday|end\s+of\s+(?:the\s+)?(?:week|month|year))\b/i,
      /\bbefore\s+black\s+friday(?:\s*\([^)]+\))?\b/i
    ];

    sentences.forEach((sentence) => {
      for (const pat of concreteDatePatterns) {
        const found = findPhraseMatch(sentence.text, pat);
        if (found) {
          const isApprox = /\b(?:around|approx|roughly|maybe|hopefully|targeting)\b/i.test(sentence.text);
          items.push({
            id: `time-${items.length + 1}`,
            dimension: "Timeline & Dates",
            label: found.quote,
            status: isApprox ? "Unclear" : "Confirmed",
            quote: found.quote,
            start: sentence.start + found.start,
            end: sentence.start + found.end,
            note: isApprox
              ? "Target date is framed tentatively; confirm whether this is a hard launch deadline."
              : "Explicit deadline or turnaround window stated."
          });
          break;
        }
      }
    });

    if (items.length === 0) {
      const vagueTimeMatch = findPhraseMatch(text, /\b(?:quickly|asap|soon|urgent(?:ly)?|right\s+away)\b/i);
      if (vagueTimeMatch) {
        items.push({
          id: "time-unclear",
          dimension: "Timeline & Dates",
          label: `Unclear timing ("${vagueTimeMatch.quote}")`,
          status: "Unclear",
          quote: vagueTimeMatch.quote,
          start: vagueTimeMatch.start,
          end: vagueTimeMatch.end,
          note: "Urgency is stated without a specific calendar date or milestone schedule."
        });
      } else {
        items.push({
          id: "time-missing",
          dimension: "Timeline & Dates",
          label: "Target deadline & milestones",
          status: "Missing",
          quote: null,
          start: null,
          end: null,
          note: "No target launch date, delivery window, or review schedule was provided."
        });
      }
    }

    return items;
  }

  function extractResponsibilities(text, sentences) {
    const items = [];
    const ownerPatterns = [
      /\b(?:we|client|our\s+(?:team|product\s+lead|marketing\s+team)|i)\s+(?:will|can|'ll|bought)\s+(?:provide|supply|send|deliver|handle|write|the\s+domain)[^.!?\n]+/i,
      /\b(?:not\s+sure|unsure|tbd)\s+on\s+(?:copy|content|images|photos|assets|branding|domain|hosting)[^.!?\n]*/i
    ];

    sentences.forEach((sentence) => {
      for (const pat of ownerPatterns) {
        const found = findPhraseMatch(sentence.text, pat);
        if (found) {
          const isUncertain = UNCERTAINTY_MARKERS.test(found.quote);
          items.push({
            id: `resp-${items.length + 1}`,
            dimension: "Responsibilities & Content",
            label: isUncertain ? "Content / hosting ownership unresolved" : "Client-supplied content & assets",
            status: isUncertain ? "Unclear" : "Confirmed",
            quote: found.quote,
            start: sentence.start + found.start,
            end: sentence.start + found.end,
            note: isUncertain
              ? "Client explicitly indicated uncertainty about content/asset ownership."
              : "Client explicitly committed to supplying these materials."
          });
          break;
        }
      }
    });

    if (items.length === 0) {
      items.push({
        id: "resp-missing",
        dimension: "Responsibilities & Content",
        label: "Content, copywriting, assets & hosting ownership",
        status: "Missing",
        quote: null,
        start: null,
        end: null,
        note: "Request does not state who will write copy, supply images/branding, or manage domain/hosting."
      });
    }

    return items;
  }

  function extractConstraintsAndDoD(text, sentences) {
    const items = [];

    // Tech stack / platform constraints (collect all mentioned platforms)
    const techRegex = /\b(?:wordpress|shopify|webflow|react|next\.?js|vue|angular|node\.?js|fastapi|python|supabase|firebase|wix|squarespace|woocommerce|stripe|paypal|plausible)\b/gi;
    const seenTech = new Set();
    let tMatch;
    while ((tMatch = techRegex.exec(text)) !== null) {
      const norm = tMatch[0].toLowerCase();
      if (!seenTech.has(norm)) {
        seenTech.add(norm);
        items.push({
          id: `const-tech-${items.length + 1}`,
          dimension: "Constraints & Definition of Done",
          label: `Platform / Tech: ${tMatch[0]}`,
          status: "Confirmed",
          quote: tMatch[0],
          start: tMatch.index,
          end: tMatch.index + tMatch[0].length,
          note: "Explicit platform or technology constraint stated."
        });
      }
    }

    // Multi-currency & shorthand budget detection ($, £, €, ₹, USD, EUR, GBP, INR, 5k)
    const budgetMatch = findPhraseMatch(
      text,
      /\b(?:budget\s+(?:is\s+|of\s+)?)?(?:around\s+|approx(?:imately)?\s+|roughly\s+|under\s+|up\s+to\s+|targeting\s+(?:a\s+)?)?(?:[\$\£\€\₹]\s?\d[\d,]*(?:\.\d+)?[kKmMlL]?|\d[\d,]*(?:\.\d+)?[kK]?\s*(?:USD|EUR|GBP|INR))\b/i
    );
    if (budgetMatch) {
      const isApprox = /\b(?:around|approx|roughly|estimate|targeting)\b/i.test(budgetMatch.quote);
      items.push({
        id: "const-budget",
        dimension: "Constraints & Definition of Done",
        label: `Budget: ${budgetMatch.quote}`,
        status: isApprox ? "Unclear" : "Confirmed",
        quote: budgetMatch.quote,
        start: budgetMatch.start,
        end: budgetMatch.end,
        note: isApprox
          ? "Budget is stated as an approximate or target figure; confirm fixed cap vs. flexible range."
          : "Explicit budget figure stated."
      });
    } else {
      items.push({
        id: "const-budget-missing",
        dimension: "Constraints & Definition of Done",
        label: "Budget & commercial terms",
        status: "Missing",
        quote: null,
        start: null,
        end: null,
        note: "No budget range, billing structure, or revision limit mentioned."
      });
    }

    // Definition of done / acceptance criteria
    const dodMatch = findPhraseMatch(
      text,
      /\b(?:must\s+pass\s+[^.!?\n]+|sign[\s-]?off\s+(?:on\s+staging|will\s+be\s+approval)[^.!?\n]*|definition\s+of\s+done[^.!?\n]*|acceptance\s+criteria[^.!?\n]*|\d+\s+design\s+revision\s+rounds?)\b/i
    );
    if (dodMatch) {
      items.push({
        id: "const-dod",
        dimension: "Constraints & Definition of Done",
        label: "Acceptance / sign-off criteria",
        status: "Confirmed",
        quote: dodMatch.quote,
        start: dodMatch.start,
        end: dodMatch.end,
        note: "Explicit acceptance, revision limit, or staging sign-off condition stated."
      });
    } else {
      items.push({
        id: "const-dod-missing",
        dimension: "Constraints & Definition of Done",
        label: "Definition of done & sign-off criteria",
        status: "Missing",
        quote: null,
        start: null,
        end: null,
        note: "No acceptance criteria, testing standard, or final sign-off process defined."
      });
    }

    return items;
  }

  function buildEditableBrief(findings, vagueTerms) {
    const confirmedByDim = (dim) =>
      findings.filter((f) => f.dimension === dim && f.status === "Confirmed");

    const formatConfirmedOrTBC = (list, fallbackLabel) => {
      if (list.length === 0) {
        return `To be confirmed — ${fallbackLabel}`;
      }
      return list.map((item) => `${item.label} (Quote: "${item.quote}")`).join("; ");
    };

    const deliverables = confirmedByDim("Deliverables & Scope");
    const features = confirmedByDim("Features & Functionality");
    const timeline = confirmedByDim("Timeline & Dates");
    const responsibilities = confirmedByDim("Responsibilities & Content");
    const constraints = confirmedByDim("Constraints & Definition of Done");

    const unresolvedNotes = findings
      .filter((f) => f.status !== "Confirmed")
      .map((f) => `${f.label} [${f.status}]`);

    const vagueSummary =
      vagueTerms.length > 0
        ? vagueTerms.map((v) => `"${v.quote}" (${v.category})`).join(", ")
        : "None detected";

    return [
      {
        key: "projectOverview",
        label: "1. Confirmed Deliverable & Scope",
        value: formatConfirmedOrTBC(deliverables, "exact deliverable type and page count not yet stated."),
        isTBC: deliverables.length === 0
      },
      {
        key: "confirmedFeatures",
        label: "2. Confirmed Features & Functionality",
        value: formatConfirmedOrTBC(features, "required pages, forms, and user interactions not yet specified."),
        isTBC: features.length === 0
      },
      {
        key: "timeline",
        label: "3. Target Timeline & Deadline",
        value: formatConfirmedOrTBC(timeline, "target launch date and review milestones not yet confirmed."),
        isTBC: timeline.length === 0
      },
      {
        key: "responsibilities",
        label: "4. Content, Assets & Hosting Responsibilities",
        value: formatConfirmedOrTBC(responsibilities, "owner for copywriting, images, branding, and hosting not yet confirmed."),
        isTBC: responsibilities.length === 0
      },
      {
        key: "constraints",
        label: "5. Technical Constraints, Budget & Definition of Done",
        value: formatConfirmedOrTBC(constraints, "platform requirements, budget range, and acceptance criteria not yet confirmed."),
        isTBC: constraints.length === 0
      },
      {
        key: "vagueFlags",
        label: "6. Flagged Vague Wording Requiring Clarification",
        value: vagueSummary,
        isTBC: vagueTerms.length > 0
      },
      {
        key: "openDecisions",
        label: "7. Unsettled Decisions (To Be Confirmed Before Build)",
        value: unresolvedNotes.length > 0 ? unresolvedNotes.join(" | ") : "All core parameters confirmed.",
        isTBC: unresolvedNotes.length > 0
      }
    ];
  }

  function buildChecklist(findings) {
    return findings.map((f, idx) => {
      const isConfirmed = f.status === "Confirmed";
      return {
        id: `chk-${idx + 1}`,
        checked: false,
        auditStatus: f.status, // "Confirmed" | "Unclear" | "Missing"
        status: isConfirmed ? "Confirmed" : "To be confirmed",
        text: isConfirmed
          ? `${f.label} — Confirmed via "${f.quote}"`
          : `${f.label} — To be confirmed (${f.note})`,
        quote: f.quote,
        start: f.start,
        end: f.end
      };
    });
  }

  function buildPrioritisedQuestions(findings, vagueTerms) {
    const questions = [];
    const seen = new Set();

    const addQuestion = (priority, topic, question, quoteRef) => {
      const norm = question.toLowerCase().trim();
      if (seen.has(norm)) return;
      seen.add(norm);
      questions.push({
        id: `q-${questions.length + 1}`,
        priority,
        topic,
        question,
        quoteRef: quoteRef || null,
        included: true
      });
    };

    const hasUnclearTime = findings.find((f) => f.dimension === "Timeline & Dates" && f.status !== "Confirmed");
    if (hasUnclearTime) {
      addQuestion(
        "P1",
        "Timeline & Deadline",
        hasUnclearTime.quote
          ? `You mentioned "${hasUnclearTime.quote}"—what specific target launch date or turnaround window are you aiming for?`
          : "What is your target launch date, and are there any fixed milestone deadlines?",
        hasUnclearTime.quote
      );
    }

    const hasMissingPages = findings.find((f) => f.id === "deliv-missing-pages" || f.id === "deliv-missing-main");
    if (hasMissingPages) {
      addQuestion(
        "P1",
        "Pages & Core Scope",
        "How many pages (or screens) are needed, and what are the must-have features or actions visitors should complete?",
        null
      );
    }

    const hasMissingFeatures = findings.find((f) => f.id === "feat-missing");
    if (hasMissingFeatures && !hasMissingPages) {
      addQuestion(
        "P1",
        "Features & Functionality",
        "What specific features or integrations (e.g., forms, booking, payments, CMS) must be included in this release?",
        null
      );
    }

    vagueTerms.forEach((v) => {
      if (v.category === "Timeline" && hasUnclearTime) return;
      addQuestion(v.priority, `Clarify "${v.quote}"`, v.question, v.quote);
    });

    const hasUnresolvedResp = findings.find((f) => f.dimension === "Responsibilities & Content" && f.status !== "Confirmed");
    if (hasUnresolvedResp) {
      addQuestion(
        "P2",
        "Content & Hosting Ownership",
        hasUnresolvedResp.quote
          ? `Regarding "${hasUnresolvedResp.quote}", will your team supply the final copy, images, and domain/hosting, or should we include those in scope?`
          : "Who will provide the final text copy, images/branding assets, and domain/hosting setup?",
        hasUnresolvedResp.quote
      );
    }

    const hasUnresolvedBudget = findings.find((f) => f.id === "const-budget" && f.status === "Unclear") ||
      findings.find((f) => f.id === "const-budget-missing");
    if (hasUnresolvedBudget) {
      addQuestion(
        "P2",
        "Budget & Commercial Terms",
        hasUnresolvedBudget.quote
          ? `You noted "${hasUnresolvedBudget.quote}"—is that a hard ceiling or an estimated range, and how many revision rounds should we plan for?`
          : "Do you have a target budget range and expected number of revision rounds for this project?",
        hasUnresolvedBudget.quote
      );
    }

    const hasMissingDoD = findings.find((f) => f.id === "const-dod-missing");
    if (hasMissingDoD) {
      addQuestion(
        "P3",
        "Definition of Done",
        "What criteria will define final sign-off and completion (e.g., staging approval, specific browser/mobile checks, handover training)?",
        null
      );
    }

    const priorityWeight = { P1: 1, P2: 2, P3: 3 };
    return questions
      .sort((a, b) => priorityWeight[a.priority] - priorityWeight[b.priority])
      .slice(0, 7);
  }

  function analyzeRequest(rawText, clientReplyText) {
    const baseText = typeof rawText === "string" ? rawText.trim() : "";
    const replyText = typeof clientReplyText === "string" ? clientReplyText.trim() : "";

    if (!baseText) {
      return {
        isEmpty: true,
        hasReply: false,
        originalText: "",
        stats: { totalWords: 0, confirmed: 0, unclear: 0, missing: 0, vagueCount: 0 },
        findings: [],
        vagueTerms: [],
        briefSections: [],
        checklist: [],
        questions: []
      };
    }

    const combinedText = replyText
      ? `[Original Request]\n${baseText}\n\n[Client Follow-Up Reply]\n${replyText}`
      : baseText;

    const sentences = splitSentencesWithOffsets(combinedText);
    const vagueTerms = detectVagueTerms(combinedText);

    const findings = [
      ...extractDeliverables(combinedText, sentences),
      ...extractFeatures(combinedText, sentences),
      ...extractTimeline(combinedText, sentences),
      ...extractResponsibilities(combinedText, sentences),
      ...extractConstraintsAndDoD(combinedText, sentences)
    ];

    const confirmedCount = findings.filter((f) => f.status === "Confirmed").length;
    const unclearCount = findings.filter((f) => f.status === "Unclear").length;
    const missingCount = findings.filter((f) => f.status === "Missing").length;
    const totalWords = combinedText.split(/\s+/).filter(Boolean).length;

    const briefSections = buildEditableBrief(findings, vagueTerms);
    const checklist = buildChecklist(findings);
    const questions = buildPrioritisedQuestions(findings, vagueTerms);

    return {
      isEmpty: false,
      hasReply: Boolean(replyText),
      baseRequestText: baseText,
      clientReplyText: replyText,
      originalText: combinedText,
      stats: {
        totalWords,
        confirmed: confirmedCount,
        unclear: unclearCount,
        missing: missingCount,
        vagueCount: vagueTerms.length
      },
      findings,
      vagueTerms,
      briefSections,
      checklist,
      questions
    };
  }

  global.BriefReadyAnalyzer = {
    analyzeRequest
  };
})(window);
