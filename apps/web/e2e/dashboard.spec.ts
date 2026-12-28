import { expect, test } from '@playwright/test';

test('navigates all 7 pages on desktop and supports mobile drawer without errors', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (err) => errors.push(err.message));

  await page.goto('/');
  await expect(page.getByText('SAMPLE DEMO DATA')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Overview', exact: true, level: 1 })).toBeVisible();

  const navTargets = [
    { label: 'Viewing History', heading: 'Viewing History' },
    { label: 'Channels', heading: 'Channels' },
    { label: 'Videos', heading: 'Videos' },
    { label: 'Monthly Reports', heading: 'Monthly Reports' },
    { label: 'Privacy & Permissions', heading: 'Privacy & Permissions' },
    { label: 'Creator Portal', heading: 'Creator Portal' },
    { label: 'Settings', heading: 'Settings' },
  ];

  for (const item of navTargets) {
    await page.getByRole('link', { name: item.label, exact: true }).click();
    await expect(
      page.getByRole('heading', { name: item.heading, exact: true, level: 1 }),
    ).toBeVisible();
  }

  // Verify responsive mobile layout & menu drawer
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole('button', { name: /Open navigation menu/i }).click();
  await page.getByRole('link', { name: 'Overview' }).click();
  await expect(page.getByRole('heading', { name: 'Overview', exact: true, level: 1 })).toBeVisible();

  expect(errors).toEqual([]);
});
