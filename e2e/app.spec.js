import { test, expect } from '@playwright/test';

test.describe('Dashboard-GS E2E', () => {
  test('hydrates, adds a project and a task, and keeps them after reload', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByRole('heading', { name: 'Dashboard-GS' })).toBeVisible();

    // Projects tab: add a project
    await page.getByRole('tab', { name: /Projects/i }).click();
    await page.getByLabel('Project Name').fill('E2E');
    await page.getByRole('button', { name: 'Add' }).click();

    // Tasks tab: add a task
    await page.getByRole('tab', { name: /Tasks/i }).click();
    await page.getByLabel('Tasks', { exact: true }).fill('first task');
    await page.getByRole('button', { name: 'Add' }).click();
    await expect(page.getByText('first task')).toBeVisible();

    // Reload -> IndexedDB keeps both
    await page.reload();
    await page.getByRole('tab', { name: /Tasks/i }).click();
    await expect(page.getByText('first task')).toBeVisible();
    await expect(page.locator('.app-title')).toContainText('E2E');
  });

  test('R-03: two tabs of the same origin do not lose a write', async ({ context }) => {
    const a = await context.newPage();
    await a.goto('/');
    await a.getByRole('tab', { name: /Projects/i }).click();
    await a.getByLabel('Project Name').fill('Shared');
    await a.getByRole('button', { name: 'Add' }).click();

    const b = await context.newPage();
    await b.goto('/');
    await b.reload(); // pick up the stored snapshot

    await a.getByRole('tab', { name: /Tasks/i }).click();
    await a.getByLabel('Tasks', { exact: true }).fill('from tab A');
    await a.getByRole('button', { name: 'Add' }).click();

    await b.getByRole('tab', { name: /Tasks/i }).click();
    await b.getByLabel('Tasks', { exact: true }).fill('from tab B');
    await b.getByRole('button', { name: 'Add' }).click();

    await a.reload();
    await a.getByRole('tab', { name: /Tasks/i }).click();
    await expect(a.getByText('from tab A')).toBeVisible();
    // Both writes must survive: the second tab refreshed from IndexedDB first.
    await expect(a.getByText('from tab B')).toBeVisible();
  });
});

test('R-03: an import preview is refused when another tab saved in the meantime', async ({ context }) => {
  const exportState = {
    schemaVersion: 3,
    projects: [{ id: 'p1', name: 'Imported', createdAt: 1 }],
    activeProjectId: 'p1',
    evidence: [], tasks: [], research: [], newsItems: [], verificationLogs: [],
    settings: { language: 'en' },
  };

  const a = await context.newPage();
  await a.goto('/');
  await a.getByRole('tab', { name: /Projects/i }).click();
  await a.getByLabel('Project Name').fill('Local');
  await a.getByRole('button', { name: 'Add' }).click();

  // tab A opens the import preview (staged, nothing written yet)
  await a.locator('input[type=file]').setInputFiles({
    name: 'export.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(exportState)),
  });
  await expect(a.getByRole('heading', { name: /Import preview/i })).toBeVisible();

  // tab B writes while the preview is open
  const b = await context.newPage();
  await b.goto('/');
  await b.getByRole('tab', { name: /Tasks/i }).click();
  await b.getByLabel('Tasks', { exact: true }).fill('from tab B');
  await b.getByRole('button', { name: 'Add' }).click();

  // tab A confirms -> refused, tab B's write survives
  await a.getByRole('button', { name: /Confirm Import/i }).click();
  await expect(a.getByRole('alert')).toContainText(/Another tab changed the workspace/i);

  await a.reload();
  await a.getByRole('tab', { name: /Tasks/i }).click();
  await expect(a.getByText('from tab B')).toBeVisible();
});
