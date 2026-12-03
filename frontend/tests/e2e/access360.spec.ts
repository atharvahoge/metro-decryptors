import { expect, test } from '@playwright/test';

declare const process: { env: Record<string, string | undefined> };

const shotDir = process.env.SCREENSHOT_DIR || 'test-results/screenshots';

test.describe('WayScout End-to-End Real Stack Flow', () => {
  test('full commuter, citizen report, admin approval, rerouting, no-route, caregiver & mobile flow', async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') {
        consoleErrors.push(msg.text());
      }
    });
    page.on('pageerror', (err) => {
      consoleErrors.push(err.message);
    });

    // 1. Open WayScout Dashboard
    await page.setViewportSize({ width: 1280, height: 860 });
    await page.goto('/');
    await expect(
      page.getByRole('heading', { name: /WayScout Synthetic Demo Station/i })
    ).toBeVisible();
    await expect(page.getByText(/SYNTHETIC DEMONSTRATION DATA/i)).toBeVisible();
    await page.screenshot({ path: `${shotDir}/01-dashboard.png`, fullPage: true });

    // 2. Open Station Explorer & inspect indoor graph (nodes + pathway edges)
    await page.getByRole('link', { name: /Station Explorer/i }).first().click();
    await expect(
      page.getByRole('heading', { name: /Floor-Aware Station Pathway Explorer/i })
    ).toBeVisible();
    await expect(
      page.getByRole('img', { name: /Indoor floor-aware station accessibility pathway graph/i })
    ).toBeVisible();
    await page.getByRole('button', { name: /Lift A/i }).first().click();
    await expect(page.getByLabel('Infrastructure Inspector')).toContainText(/asset-lift-a/i);
    await page.getByRole('button', { name: /Pathway edge-ramp-b-l0-l1/i }).click();
    await expect(page.getByLabel('Infrastructure Inspector')).toContainText(/Pathway Edge/i);
    await page.screenshot({ path: `${shotDir}/02-station-explorer.png`, fullPage: true });

    // 3. Plan Wheelchair route -> Lift A
    await page.getByRole('link', { name: /Journey Planner/i }).first().click();
    await page.getByRole('button', { name: /Plan Accessible Route/i }).click();
    await expect(page.getByText(/Verified Accessible Route Found/i)).toBeVisible();
    await expect(page.getByRole('heading', { name: /Why This Route\?/i })).toBeVisible();
    await expect(page.locator('ol').getByText(/Lift A — Concourse Stop/i).first()).toBeVisible();

    // 3b. Verify GENERAL commuter allows Stairway C while still excluding unavailable assets
    await page.locator('#profile-select').selectOption('GENERAL');
    await page.getByRole('button', { name: /Plan Accessible Route/i }).click();
    await expect(page.getByText(/Lowest explainable accessibility cost.*GENERAL/i).first()).toBeVisible();
    await expect(page.locator('ol').getByText(/Upper Stairway C2/i).first()).toBeVisible();
    await page.locator('#profile-select').selectOption('WHEELCHAIR');
    await page.getByRole('button', { name: /Plan Accessible Route/i }).click();
    await expect(page.getByText(/Lowest explainable accessibility cost.*WHEELCHAIR/i).first()).toBeVisible();

    // Generate Caregiver Card
    await page.getByRole('button', { name: /Generate Share Card/i }).click();
    const shareLink = page.locator('a[href^="/caregiver/"]');
    await expect(shareLink).toBeVisible();
    const caregiverHref = await shareLink.getAttribute('href');
    await page.screenshot({ path: `${shotDir}/03-planner-lift-a.png`, fullPage: true });

    // 4. Citizen submits simulated Lift A outage -> pending only, does NOT change verified status or reroute
    await page.getByRole('link', { name: /Report Issue/i }).first().click();
    await page.getByLabel(/Description/i).fill('Simulated Lift A outage at L1 concourse');
    await page.getByRole('button', { name: /Submit Accessibility Report/i }).click();
    await expect(page.getByText(/Report Recorded/i)).toBeVisible();

    // Confirm pending report keeps Verification: VERIFIED while warning REPORTED DOWN
    await page.getByRole('link', { name: /Station Explorer/i }).first().click();
    await page.getByRole('button', { name: /Lift A/i }).first().click();
    await expect(page.getByLabel('Infrastructure Inspector')).toContainText('VERIFIED');
    await expect(page.getByLabel('Infrastructure Inspector')).toContainText('REPORTED_DOWN');

    // 5. Admin signs in & approves Lift A outage -> reroutes to Ramp B
    await page.getByRole('link', { name: /Admin Console/i }).first().click();
    await page.getByRole('button', { name: /Sign In \(Dev Demo Auth\)/i }).click();
    await expect(page.getByText(/WayScout Administration Console/i)).toBeVisible();

    const approveBtn = page.getByRole('button', { name: /Approve Outage/i }).first();
    await approveBtn.click();
    await expect(page.getByText('APPROVED').first()).toBeVisible();

    // Verify planner revalidates to Ramp B
    await page.getByRole('link', { name: /Journey Planner/i }).first().click();
    await page.getByRole('button', { name: /Revalidate/i }).click();
    await expect(page.locator('ol').getByText(/Accessible Ramp B/i).first()).toBeVisible();
    await page.screenshot({ path: `${shotDir}/04-planner-ramp-b-reroute.png`, fullPage: true });

    // 6. Report & approve Ramp B outage -> explicit No Verified Accessible Alternative Found
    await page.getByRole('link', { name: /Report Issue/i }).first().click();
    await page.getByLabel(/Infrastructure Asset/i).selectOption('asset-ramp-b');
    await page.getByLabel(/Issue Type/i).selectOption('RAMP_BLOCKED');
    await page.getByLabel(/Description/i).fill('Simulated Ramp B maintenance closure');
    await page.getByRole('button', { name: /Submit Accessibility Report/i }).click();
    await expect(page.getByText(/Report Recorded/i)).toBeVisible();

    await page.getByRole('link', { name: /Admin Console/i }).first().click();
    await page.getByRole('button', { name: /Approve Outage/i }).first().click();

    await page.getByRole('link', { name: /Journey Planner/i }).first().click();
    await page.getByRole('button', { name: /Revalidate/i }).click();
    await expect(page.getByText(/No Verified Accessible Alternative Found/i)).toBeVisible();
    await expect(page.getByText(/Blocking Infrastructure/i)).toBeVisible();
    await page.screenshot({ path: `${shotDir}/05-no-accessible-route.png`, fullPage: true });

    // 7. Caregiver card opens and reflects latest NO_VERIFIED_ACCESSIBLE_ROUTE state
    if (caregiverHref) {
      await page.goto(caregiverHref);
      await expect(page.getByText('NO VERIFIED ACCESSIBLE ROUTE', { exact: true })).toBeVisible();
      await page.screenshot({ path: `${shotDir}/06-caregiver-card-live.png`, fullPage: true });
    }

    // 8. Check Analytics & AI Assist fallback
    await page.goto('/analytics');
    await expect(page.getByText(/SIMULATED DATA/i).first()).toBeVisible();
    await page.screenshot({ path: `${shotDir}/07-analytics.png`, fullPage: true });

    await page.goto('/assistant');
    await expect(page.getByText(/Gemini Assistive Layer/i)).toBeVisible();
    await expect(page.getByText(/AI Service Unavailable/i)).toBeVisible();

    // 8b. Admin Survey Tab verification (Station/Floor/Node/Edge authoring & validation)
    await page.goto('/admin');
    await page.getByRole('tab', { name: /Station Survey & Graph Tools/i }).click();
    await page.getByRole('button', { name: /Validate Graph Connectivity/i }).click();
    await expect(page.getByText(/Step-Free Reachable: true/i)).toBeVisible();
    await page.screenshot({ path: `${shotDir}/08-admin-survey.png`, fullPage: true });

    // 9. Mobile viewport check + no horizontal overflow + keyboard focus + mobile drawer station selector
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/');
    await expect(page.getByRole('heading', { name: /Recent Planned Journeys/i })).toBeVisible();
    await expect(page.locator('main').getByText(/node-ent-east/i).first()).toBeVisible();
    const menuBtn = page.getByRole('button', { name: /Toggle navigation menu/i });
    await expect(menuBtn).toBeVisible();
    const hasOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth
    );
    expect(hasOverflow).toBe(false);
    await page.keyboard.press('Tab');
    await expect(page.getByRole('link', { name: /Skip to main content/i })).toBeFocused();
    await menuBtn.click();
    await expect(page.locator('#mobile-station-select')).toBeVisible();
    await menuBtn.click();
    await page.screenshot({ path: `${shotDir}/10-mobile-dashboard.png`, fullPage: true });

    expect(consoleErrors).toEqual([]);
  });

  test('offline mode displays cached last route with explicit stale disclosure', async ({
    page,
  }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await page.goto('/plan');
    await page.getByRole('button', { name: /Plan Accessible Route/i }).click();
    await expect(
      page.getByRole('heading', {
        name: /Verified Accessible Route Found|No Verified Accessible Alternative Found/i,
      })
    ).toBeVisible();

    await page.context().setOffline(true);
    await page.evaluate(() => window.dispatchEvent(new Event('offline')));
    await expect(page.getByText(/Offline Mode — Showing Cached Last Route/i)).toBeVisible();
    await expect(page.getByText(/Offline Cached Route — Potentially Stale/i)).toBeVisible();
    await page.screenshot({ path: `${shotDir}/09-offline-stale-route.png`, fullPage: true });

    expect(pageErrors).toEqual([]);
  });
});
