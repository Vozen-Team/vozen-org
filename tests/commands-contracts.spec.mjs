
import { test, expect } from '@playwright/test';

const ttsContracts = [
  ['/translate', 'text (required text, optional locale) · preview (required text and locale, Manage Server) · Both require a translation provider · speak-language saves a preference that is not used during playback · language · status · enable · disable · clear · map-add · map-remove · map-list · opt-out', 'text (text obrigatório, locale opcional) · preview (text e locale obrigatórios, Gerir Servidor) · Ambos precisam de um fornecedor de tradução · speak-language guarda uma preferência que não é usada na reprodução · language · status · enable · disable · clear · map-add · map-remove · map-list · opt-out'],
  ['/joke <language> <laughter>', 'Laughter required (true or false) · optional engine', 'laughter obrigatório (true ou false) · engine opcional'],
  ['/sound', 'Optional name · lists sounds when omitted', 'name opcional · lista os sons se omitido'],
  ['/randomizer <language> <engine>', 'options uses the first 50 non-empty comma-separated choices (1000 characters total) and takes precedence over amount · without options, amount (2–5) opens a form (120 characters per choice) · leave both blank to choose a count', 'options usa as primeiras 50 escolhas não vazias separadas por vírgulas (1000 caracteres no total) e tem prioridade sobre amount · sem options, amount (2–5) abre um formulário (120 caracteres por escolha) · deixa ambos vazios para escolher a quantidade'],
  ['/rizz <language> <engine>', 'Needs personal Plus or server Premium. Optional sound.', 'Requer Plus pessoal ou Premium no servidor. A opção sound é facultativa.'],
  ['/8-ball <question> <language> <engine>'],
  ['/fortune <language> <engine>'],
  ['/fact <language> <engine>'],
  ['/wyr <language> <engine>'],
];
const helperEventCommands = ['edit', 'register', 'unregister', 'checkin', 'attendees', 'cancel'];
const helperContracts = [
  ['/privacy', 'data · erase · welcome-dms · delete-tag · delete-suggestion', 'data · erase · welcome-dms · delete-tag · delete-suggestion'],
  ['/leaderboard-privacy <show>'],
  ['/softban <user>', 'Deletes the member\'s messages from the last 24 hours', 'Apaga as mensagens do membro das últimas 24 horas'],
  ...helperEventCommands.map(name => [
    `/event-${name} <event_id>`,
    'Copy the full event_id from /event-list',
    'Copia o event_id completo a partir de /event-list',
  ]),
];

async function expectContractRows(catalogue, contracts, language) {
  for (const [name, english, portuguese] of contracts) {
    const row = catalogue.locator('.command-row').filter({ has: catalogue.page().getByText(name, { exact: true }) });
    await expect(row, name).toHaveCount(1);
    if (english) {
      await expect(row.locator('.command-row__usage'), name).toHaveText(language === 'pt' ? portuguese : english);
    }
  }
}

test.describe('corrected command contracts', () => {
  for (const language of ['en', 'pt']) {
    test(`interactive ${language}`, async ({ page }) => {
      await page.goto('/commands/');
      if (language === 'pt') {
        await page.locator('#langBtn').click();
        await page.locator('#langPanel [data-lang="pt"]').click();
        await expect(page.locator('html')).toHaveAttribute('lang', /^pt/);
      }
      await expect(page.locator('.commands-legend li').nth(2).locator('span').last())
        .toHaveText(language === 'pt'
          ? 'Requer as permissões do Discord para essa ação'
          : 'Requires the Discord permissions for that action');
      const catalogue = page.locator('#commandGroups');
      await expectContractRows(catalogue, ttsContracts, language);
      await page.locator('[data-command-product="helper"]').click();
      await expectContractRows(catalogue, helperContracts, language);
      for (const [command, permission] of [['/ban <user>', /ban members/i], ['/kick <user>', /kick members/i]]) {
        const row = catalogue.locator('.command-row').filter({ has: page.getByText(command, { exact: true }) });
        await expect(row.locator('.command-tag')).toHaveAttribute('title', permission);
      }
      await page.locator('#commandSearch').fill('event_id');
      await expect(catalogue.locator('.command-row')).toHaveCount(6);
    });
  }

  test('static HTML without JavaScript', async ({ browser }) => {
    const context = await browser.newContext({ javaScriptEnabled: false, serviceWorkers: 'block' });
    try {
      const page = await context.newPage();
      await page.goto('/commands/');
      await expect(page.locator('.commands-legend li').nth(2).locator('span').last())
        .toHaveText('Requires the Discord permissions for that action');
      await expectContractRows(page.locator('#catalogue-tts'), ttsContracts, 'en');
      await expectContractRows(page.locator('#catalogue-helper'), helperContracts, 'en');
      const softban = page.locator('#catalogue-helper .command-row').filter({ has: page.getByText('/softban <user>', { exact: true }) });
      await expect(softban.locator('p')).toHaveText('Ban and immediately unban a member to clear recent messages');
    } finally {
      await context.close();
    }
  });
});

test('commands keep their own description in Portuguese and the legend follows a second language change', async ({ page }) => {
  await page.goto('/commands/');
  const choose = async (code) => {
    await page.locator('#langBtn').click();
    await page.locator(`#langPanel [data-lang="${code}"]`).click();
    await expect(page.locator('html')).toHaveAttribute('data-vozen-locale', code);
  };
  await choose('pt');
  await page.locator('[data-command-product="helper"]').click();
  for (const [name, description] of [['/ban <user>', 'Ban a member'], ['/purge <count>', 'Delete recent messages']]) {
    const text = page.locator('.command-row').filter({ has: page.getByText(name, { exact: true }) }).locator('.command-row__copy > p');
    await expect(text).toHaveText(description);
    await expect(text).toHaveAttribute('lang', 'en');
    await expect(text).toHaveAttribute('dir', 'ltr');
  }
  await page.locator('#commandSearch').fill('recent messages');
  await expect(page.locator('.command-row code').filter({ hasText: '/purge' })).toHaveCount(1);
  const legend = page.locator('.commands-legend .command-tag');
  await expect(legend.first()).toHaveText('Gratuito');
  await choose('fr');
  await expect(legend.first()).toHaveText('Gratuit');
});

test('searching a full slash path opens its registered syntax in Portuguese on mobile', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto('/commands/');
  await page.locator('#langBtn').click();
  await page.locator('#langPanel [data-lang="pt"]').click();
  await expect(page.locator('html')).toHaveAttribute('lang', /^pt/);
  const search = page.locator('#commandSearch');
  await search.fill('/voice preview');
  const syntax = page.locator('.command-row__syntax');
  await expect(syntax).toHaveCount(1);
  await expect(syntax.locator('summary')).toHaveText('Sintaxe do comando');
  await expect(syntax.getByText('<obrigatório> · [opcional]', {exact: true})).toBeVisible();
  await expect(syntax.getByText('/voice preview [model] [engine]', {exact: true})).toBeVisible();
  await expect(syntax.getByText('/voice set <model> [speed] [engine]', {exact: true})).toBeVisible();
  expect(await syntax.evaluate(element => element.scrollWidth <= element.clientWidth + 1)).toBe(true);

  await search.fill('config block-word add');
  await expect(syntax.getByText('/config block-word add <word>', {exact: true})).toBeVisible();
  await search.fill('translate preview');
  await expect(syntax.getByText('/translate text <text> [locale]', {exact: true})).toBeVisible();
  await expect(syntax.getByText('/translate preview <text> <locale>', {exact: true})).toBeVisible();
});

test('native syntax disclosure works without JavaScript', async ({ browser }) => {
  const context = await browser.newContext({ javaScriptEnabled: false, serviceWorkers: 'block' });
  try {
    const page = await context.newPage();
    await page.goto('/commands/');
    const details = page.locator('#catalogue-tts .command-row__syntax').filter({
      has: page.getByText('/config max-chars <value>', {exact: true}),
    });
    const example = details.getByText('/config max-chars <value>', {exact: true});
    await expect(example).toBeHidden();
    await details.locator('summary').focus();
    await page.keyboard.press('Enter');
    await expect(example).toBeVisible();
    await expect(details.getByText('/config priority-role [role]', {exact: true})).toBeVisible();
    const helperPrivacy = page.locator('#catalogue-helper .command-row__syntax').filter({ hasText: '/privacy data' });
    await expect(helperPrivacy.locator('samp')).toHaveText([
      '/privacy data', '/privacy erase', '/privacy welcome-dms <receive>', '/privacy delete-tag <name>', '/privacy delete-suggestion <id>',
    ]);
    const music = page.locator('#catalogue-music .command-row__syntax');
    await expect(music).toHaveCount(8);
    await expect(music.filter({hasText:'/privacy'}).locator('samp')).toHaveText('/privacy [enabled] [visible] [erase]');
  } finally { await context.close(); }
});

test('Music optional arguments are found by concrete syntax and the skip policy includes Free listeners', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto('/commands/');
  await page.locator('[data-command-product="music"]').click();
  const search = page.locator('#commandSearch');
  const catalogue = page.locator('#commandGroups');
  await search.fill('/privacy erase:true');
  await expect(catalogue.locator('.command-row')).toHaveCount(1);
  await expect(catalogue.getByText('/privacy [enabled] [visible] [erase]', { exact: true })).toBeVisible();
  await search.fill('/skip');
  const skip = catalogue.locator('.command-row').filter({ has: page.getByText('/skip', { exact: true }) });
  await expect(skip.locator('.command-row__usage')).toContainText('Eligible Free listeners can join an existing majority vote.');
  await page.locator('#langBtn').click();
  await page.locator('#langPanel [data-lang="pt"]').click();
  await expect(skip.locator('.command-tag').first()).toHaveAttribute('title', /Ouvintes Free elegíveis podem participar/);
  await expect(skip.locator('.command-row__usage')).toContainText('votação por maioria já iniciada');
});

test.describe('Music radio mode requirements', () => {
  for (const language of ['en', 'pt']) {
    test(`limits the Top.gg vote to 24/7 (${language})`, async ({ page }) => {
      await page.goto('/commands/');
      if (language === 'pt') {
        await page.locator('#langBtn').click();
        await page.locator('#langPanel [data-lang="pt"]').click();
        await expect(page.locator('html')).toHaveAttribute('lang', /^pt/);
      }
      await page.locator('[data-command-product="music"]').click();
      await page.locator('#commandSearch').fill('/radio-mode');
      const row = page.locator('.command-row');
      await expect(row.locator('code')).toHaveText('/radio-mode');
      await expect(row.locator('.command-row__syntax samp')).toHaveText('/radio-mode [mode] [channel]');
      await expect(row.locator('.command-tag--premium')).toHaveAttribute('title',
        'Auto-join and setting a fixed voice channel require server Premium when plan checks are enabled.');
      const usage = row.locator('.command-row__usage');
      await expect(usage).toContainText(language === 'pt'
        ? 'para mudar para 24/7 se a verificação de votos estiver ativa'
        : '24/7 as Free requires a current Top.gg vote when vote checks are enabled');
      await expect(usage).toContainText(language === 'pt'
        ? 'Auto-join exige Premium no servidor'
        : 'Auto-join requires server Premium');
      await expect(usage).toContainText(language === 'pt'
        ? 'canal de texto para notificações'
        : 'notification text channel');
    });
  }
});

test.describe('server Premium activation', () => {
  for (const language of ['en', 'pt']) {
    test(`only Helper and Music link to the account activation flow (${language})`, async ({ page }) => {
      await page.goto('/commands/');
      if (language === 'pt') {
        await page.locator('#langBtn').click();
        await page.locator('#langPanel [data-lang="pt"]').click();
        await expect(page.locator('html')).toHaveAttribute('lang', /^pt/);
      }
      const search = page.locator('#commandSearch');
      for (const product of ['helper', 'music']) {
        await page.locator(`[data-command-product="${product}"]`).click();
        await search.fill('/premium activate');
        const row = page.locator('.command-row');
        await expect(row).toHaveCount(1);
        await expect(row.locator('code')).toHaveText('/premium');
        await expect(row.locator('.command-row__syntax samp')).toHaveText(['/premium activate']);
        await expect(row.locator('.command-tag')).toHaveAttribute('title', /manage server/);
        await expect(row.locator('.command-row__usage')).toContainText(language === 'pt'
          ? 'Ativar Premium em A tua conta'
          : 'Activate Premium in Your account');
        await expect(row.locator('.command-row__usage')).toContainText(language === 'pt'
          ? 'uma licença livre'
          : 'a free licence');
      }
      await page.locator('[data-command-product="tts"]').click();
      await search.fill('/premium activate');
      await expect(page.locator('.command-row__syntax samp')).toHaveText([
        '/premium info', '/premium activate', '/premium deactivate',
      ]);
    });
  }
});
