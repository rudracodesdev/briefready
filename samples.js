/**
 * BriefReady — Curated Sample Project Requests
 * Covers the canonical benchmark snippet, structured emails, vague Slack DMs,
 * and arbitrary multi-feature SaaS requests to verify general-purpose extraction.
 */
(function (global) {
  "use strict";

  const SAMPLE_REQUESTS = [
    {
      id: "benchmark-minimal",
      label: "Example: Modern Website Quickly",
      sourceType: "Chat Snippet",
      text: "Build a modern website quickly",
      sampleReply: "We need a 4-page marketing site (Home, Services, About, Contact) with a lead capture form. Target launch is December 18, 2026. We will provide all copy and logo files, and we are targeting a $2,500 budget."
    },
    {
      id: "dental-email",
      label: "Client Email: Dental Clinic Site",
      sourceType: "Email",
      text: "Hi! We need a 5-page marketing website for our dental clinic by November 15. It must include an online appointment booking form, a services page, doctor profiles, and a contact map. We will provide all doctor photos and service descriptions, and we need it built on WordPress with a clean, simple look. Budget is around $3,500.",
      sampleReply: "Confirmed: $3,500 is our firm cap including up to 2 design revision rounds. Final sign-off will be approval on your staging link."
    },
    {
      id: "slack-landing",
      label: "Slack DM: Startup Landing Page",
      sourceType: "Slack Message",
      text: "Hey can you make a simple landing page with email waitlist signup ASAP? Need it to look super sleek and mobile friendly for our beta launch. Not sure on copy or domain hosting yet, and we might need analytics later.",
      sampleReply: "By ASAP we mean within 10 days. Keep v1 to just the waitlist landing page with Plausible analytics. We bought the domain on Namecheap and will send copy by Friday."
    },
    {
      id: "b2b-portal",
      label: "Unseen Prompt: B2B Client Portal",
      sourceType: "Email",
      text: "Looking to build a B2B client portal with role-based permissions, PDF invoice export, and webhook notifications by 2026-12-20. Built on React and Supabase. Budget is €4,500. Must pass staging QA sign-off before go-live.",
      sampleReply: "Our product lead will supply all API schemas and branding assets before kickoff."
    }
  ];

  global.BriefReadySamples = SAMPLE_REQUESTS;
})(window);
