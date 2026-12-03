# ACCESS360 — Demonstration Script

> **Disclosure:** The built-in demonstration station (`synthetic-demo-station`) uses **SYNTHETIC DEMONSTRATION DATA — NOT A PHYSICALLY SURVEYED PUNE METRO STATION.**

## End-to-End Flow
1. **Explore Station:** Open ACCESS360 → select **ACCESS360 Synthetic Demo Station** → open **Station Explorer**. Inspect floors (`L0 Street`, `L1 Concourse`, `L2 Platform`) and note Lift A (primary), Ramp Corridor B (accessible fallback), and Stairway C (shorter but inaccessible for wheelchairs).
2. **Scenario 1 — Wheelchair Primary Route (Lift A):** In **Journey Planner**, select `Wheelchair` profile, Origin `Main East Entrance (L0)`, Destination `Platform 1 (L2)`. Click **Plan Accessible Route**. Verify the route uses **Lift A**, lists applied hard constraints, verified/fresh asset counts, and explicitly excludes Stairway C.
3. **Pending Citizen Report Does Not Reroute:** Open **Report Incident**, select `Lift A`, choose `Lift not functioning`, submit a simulated report. Return to Journey Planner / Explorer: verify Lift A shows `REPORTED_DOWN` warning badge while confirmed status remains intact and the route does **not** automatically reroute.
4. **Scenario 2 & 3 — Admin Approves Simulated Lift A Outage → Ramp Alternative:** Open **Admin Console**, sign in with demo admin credentials (dev mode only), review the pending Lift A report, and click **Approve Outage**. Observe `graph_version` increment, live SSE disruption alert in the commuter view, and automatic revalidation selecting **Accessible Ramp Route B**.
5. **Scenario 4 & 5 — All Compliant Routes Blocked → Explicit No-Route Outcome:** In **Admin Console**, approve a simulated outage on **Ramp B**. Return to Journey Planner / Caregiver Card: observe explicit **`NO_VERIFIED_ACCESSIBLE_ROUTE`** result naming Lift A and Ramp B as blockers, failed constraints, and configurable station staff assistance guidance.
6. **Caregiver Journey Card:** Generate a shareable Caregiver Card, open its token URL (or scan QR), and verify it fetches live backend status and revalidates when disruptions are resolved/approved.
7. **Gemini AI & Offline Fallback:** Test natural-language preference extraction and signage interpretation (requires `GEMINI_API_KEY`), and test offline mode by disconnecting network to verify last-route cache with explicit stale disclosure.

