# Project Rules - Life Ledger Unified Life OS

## System Integrity and Compatibility
- Always maintain full backward compatibility and production stability.
- Do not redesign the visual styling (glassmorphism cards, glowing accents, specific color tokens) unless absolutely necessary and requested.
- Ensure all modules sync to Firestore (when active) and fall back seamlessly to LocalStorage (when offline or offline rate-limits).

## Unified Life OS Requirement
- Reject any implementation of isolated features that do not directly connect to and strengthen Life Ledger's unified architecture.
- Every entity (goals, habits, daily reflections, health vitals, achievements) must link to the centralized Life Graph database.

## Five-Point Feature Justification Gate
Before implementing any feature, the agent must document and present the following 5 justifications to the user:
1. **Why it exists**: The core problem it solves.
2. **Connection to the Life Graph**: How it relates to other nodes and edges.
3. **AI Utility**: How the AI companion (Gemini / Offline) will consume or write to this feature.
4. **Retention Value**: How it drives long-term user retention.
5. **Roadmap Alignment**: How it aligns with the 10-year eudaimonic life tracking roadmap.
