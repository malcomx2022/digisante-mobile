import { expect, test, type Locator } from '@playwright/test';

import { registerAndLogin } from './helpers';

// Défauts d'écran relevés le 10/12/2026 en parcourant tous les espaces.

/** Le texte d'un élément `card-pagne` reste-t-il hors du coin coupé (18 px) ? */
async function clearsCutCorner(el: Locator): Promise<boolean> {
  return el.evaluate((node) => {
    const box = node.getBoundingClientRect();
    const range = document.createRange();
    range.selectNodeContents(node);
    // Chaque ligne de texte : son bord droit doit rester à gauche de la diagonale
    // qui va de (droite − 18, haut) à (droite, haut + 18).
    return [...range.getClientRects()].every((r) => r.right <= box.right - 18 + Math.max(0, r.top - box.top) + 0.5);
  });
}

test('accueil patient : prénom (pas le numéro), tuiles sans texte rogné, aucun 401 au rechargement', async ({ page }) => {
  const phone = await registerAndLogin(page, { firstName: 'Awa', lastName: 'Ecran' });
  await page.goto('/patient');
  const heading = page.getByRole('heading', { level: 1 });
  await expect(heading).toHaveText(/Awa/);
  await expect(heading).not.toHaveText(new RegExp(phone.replace('+', '\\+')));

  // Aucune tuile ne déborde (« Téléconsultation » était coupée par le clip-path).
  const tiles = page.locator('main a.card-pagne');
  await expect(tiles.first()).toBeVisible();
  for (const tile of await tiles.all()) {
    expect(await tile.evaluate((n) => n.scrollWidth <= n.clientWidth), await tile.innerText()).toBe(true);
  }

  // Rechargement : les appels attendent le refresh en vol au lieu de partir sans jeton.
  const unauthorized: string[] = [];
  page.on('response', (r) => {
    const path = new URL(r.url()).pathname;
    if (path.startsWith('/api/v1/') && !path.startsWith('/api/v1/auth/') && r.status() === 401) unauthorized.push(path);
  });
  await page.reload();
  await expect(heading).toHaveText(/Awa/);
  await page.goto('/patient/dmp');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await page.waitForLoadState('networkidle');
  expect(unauthorized).toEqual([]);
});

test('accueil médecin : « Dr » suivi du nom, badge PRO non rogné', async ({ page }) => {
  await registerAndLogin(page, { role: 'Médecin', firstName: 'Kofi', lastName: 'Mensah' });
  await page.goto('/pro');
  await expect(page.locator('header').getByText('Dr Kofi Mensah')).toBeVisible();
  const badge = page.locator('header').getByText('PRO', { exact: true });
  await expect(badge).toBeVisible();
  expect(await clearsCutCorner(badge)).toBe(true);
});
