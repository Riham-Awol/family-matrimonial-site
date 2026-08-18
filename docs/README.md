# 📚 Entewawek — Documentation

Complete documentation for **Entewawek**, a bilingual (English / Amharic)
full-stack matrimonial and family-connection platform.

| Document | What's inside |
| -------- | ------------- |
| **[Requirements Specification](./REQUIREMENTS.md)** | Purpose, scope, functional requirements (FR), non-functional requirements (NFR), user roles, constraints and assumptions. |
| **[Technical Documentation](./TECHNICAL.md)** | System architecture, technology stack, data model, complete REST + WebSocket API reference, compatibility engine, security model, deployment and operations. |
| **[User Manual](./USER_MANUAL.md)** | Step-by-step end-user guide for every feature, with tips and troubleshooting. |
| **[Project README](../README.md)** | Quick start, feature summary and repository layout. |

## Document control

| Field | Value |
| ----- | ----- |
| Product | Entewawek Matrimonial Platform |
| Version | 1.0 |
| Status | Released |
| Last updated | 2026-08-07 |
| Audience | Product owner, developers, testers, operators, end users |

## At a glance

- **What it is:** a web application that helps people find a compatible
  marriage partner, build a rich family profile, connect their family with
  other families, and communicate in real time — in English or Amharic.
- **How it's built:** a single Node.js / Express server that serves a
  vanilla-JavaScript single-page frontend, a REST API, and a WebSocket chat
  hub, backed by a JSON-file store (local) or Upstash Redis (cloud).
- **Cost model:** the app runs with **no paid third-party services**. The
  "smart" matching and chat-opener suggestions run on a built-in on-server
  engine — no external AI API and no API keys. Optional PayPal is the only
  external integration, and only if online Premium payment is enabled.
