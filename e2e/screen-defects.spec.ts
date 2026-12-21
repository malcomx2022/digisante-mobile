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

test('connexion sur un nouvel appareil : l’interface prend la langue du compte', async ({ browser }) => {
  // Compte créé en anglais sur un premier appareil.
  const first = await browser.newContext();
  const page1 = await first.newPage();
  await page1.addInitScript(() => localStorage.setItem('digisante.lang', 'EN'));
  const phone = await registerAndLogin(page1, { firstName: 'Ama', lastName: 'Device' });
  await first.close();

  // Nouvel appareil, aucune langue enregistrée : l'écran de connexion est en français.
  const second = await browser.newContext();
  const page = await second.newPage();
  await page.goto('/login');
  await page.getByLabel(/téléphone/i).fill(phone);
  await page.getByRole('button', { name: /recevoir le code/i }).click();
  const hint = page.getByText(/dev:\s*\d{6}/);
  await expect(hint).toBeVisible();
  const code = (await hint.textContent())?.match(/dev:\s*(\d{6})/)?.[1];
  await page.getByLabel(/code/i).fill(code!);
  await page.getByRole('button', { name: /vérifier/i }).click();
  await page.waitForURL(/\/patient(\/|$)/);

  // Après connexion, la langue du compte s'applique et reste choisie.
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  expect(await page.evaluate(() => localStorage.getItem('digisante.lang'))).toBe('EN');
  await second.close();
});

test('ASC mobile : le champ téléphone ne déborde pas de sa carte', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await registerAndLogin(page, { role: 'Agent de santé', firstName: 'Relais', lastName: 'Mobile' });
  await page.goto('/asc');
  const phone = page.getByPlaceholder(/téléphone/i);
  await expect(phone).toBeVisible();
  const overflow = await phone.evaluate((input) => {
    const card = input.closest('.card-pagne') ?? input.parentElement!;
    return input.getBoundingClientRect().right - card.getBoundingClientRect().right;
  });
  expect(overflow).toBeLessThanOrEqual(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});

test('diaspora : le solde du portefeuille est lisible (pas de texte blanc sur fond blanc)', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await registerAndLogin(page, { role: 'Diaspora', firstName: 'Kossi', lastName: 'Solde' });
  for (const route of ['/diaspora', '/diaspora/wallet']) {
    await page.goto(route);
    const label = page.getByText('Solde', { exact: true });
    await expect(label).toBeVisible();
    const colors = await label.evaluate((node) => {
      let card: Element | null = node;
      while (card && !card.classList.contains('card-pagne')) card = card.parentElement;
      return { text: getComputedStyle(node).color, background: getComputedStyle(card!).backgroundColor };
    });
    expect(colors.background, route).not.toBe('rgb(255, 255, 255)');
    expect(colors.text, route).not.toBe(colors.background);
    await expect(page.getByText(/XOF/).first()).toBeVisible();
  }

  // Barre du bas : les icônes restent alignées malgré « Mon portefeuille » sur deux lignes.
  const icons = page.locator('nav a:not([aria-label]) svg');
  const tops = await icons.evaluateAll((nodes) => nodes.map((n) => Math.round(n.getBoundingClientRect().top)));
  expect(new Set(tops).size, `${tops}`).toBe(1);
});

test('pharmacie mobile : les actions de l’en-tête restent dans l’écran', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await registerAndLogin(page, { role: 'Pharmacie', firstName: 'Officine', lastName: 'Ecran' });
  await page.goto('/pharmacie');
  for (const name of [/historique/i, /profil/i]) {
    const link = page.getByRole('link', { name }).first();
    await expect(link).toBeVisible();
    const box = await link.boundingBox();
    expect(box!.x + box!.width).toBeLessThanOrEqual(390 - 16);
  }
});

// Revue du 21/12/2026 : le contenu remonte sous l'en-tête (`-mt-10`) pour qu'une carte le
// chevauche ; un état vide sans fond, placé en premier, s'affichait SUR la barre kente.
test('état vide en tête de page : affiché sous l’en-tête, pas sur la barre kente', async ({ page }) => {
  await registerAndLogin(page, { firstName: 'Vide', lastName: 'Ecran' });
  for (const [path, label] of [['/patient/notifications', /aucune notification/i], ['/patient/reminders', /./]] as const) {
    await page.goto(path);
    const empty = page.locator('main > .state-block').first();
    await expect(empty).toHaveText(label);
    const headerBottom = await page.locator('header').first().evaluate((n) => n.getBoundingClientRect().bottom);
    const textTop = await empty.evaluate((node) => {
      const range = document.createRange();
      range.selectNodeContents(node);
      return range.getBoundingClientRect().top;
    });
    expect(textTop, path).toBeGreaterThanOrEqual(headerBottom);
  }
});
