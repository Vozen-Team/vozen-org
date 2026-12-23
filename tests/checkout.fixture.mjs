const headers = {
  'access-control-allow-origin': '*',
  'access-control-allow-headers': 'authorization, content-type',
  'access-control-allow-methods': 'GET, POST, OPTIONS',
};

// Like the real Stripe.js, this double refuses a second form while one is alive.
const stripeDouble = `
  window.checkoutForms = [];
  let alive = 0;
  window.Stripe = () => ({
    async createEmbeddedCheckoutPage({ clientSecret }) {
      if (alive) throw new Error('You cannot have multiple Embedded Checkout objects.');
      alive += 1;
      let frame;
      return {
        mount(selector) {
          frame = document.createElement('iframe');
          frame.title = 'Payment form';
          document.querySelector(selector).append(frame);
          frame.contentDocument.body.innerHTML = '<input aria-label="Card number">';
          window.checkoutForms.push(clientSecret);
        },
        destroy() { alive -= 1; frame?.remove(); },
      };
    },
  });
`;

export const paymentSession = name => ({
  clientSecret: `cs_${name}`, publishableKey: 'pk_test_fixture', sessionId: `session_${name}`,
});

// Ticks the box that comes before every new payment and continues.
export async function acceptStart(page) {
  await page.locator('#vozenBillingAccept').check();
  await page.locator('#vozenBillingConsent button').click();
}

// Signed-in visitor on /premium. `reply(path, body)` answers the payment API with { status, json }.
export async function mockCheckout(page, reply) {
  const requests = [];
  await page.addInitScript(() => {
    window.VOZEN_ECOSYSTEM_CLIENT_ID = '123456789012345678';
    sessionStorage.setItem('vozen.oauth.client', window.VOZEN_ECOSYSTEM_CLIENT_ID);
    sessionStorage.setItem('vozen.ecosystem.dtoken', 'synthetic-checkout-account-token');
    sessionStorage.setItem('vozen.ecosystem.authexp', String(Date.now() + 3_600_000));
  });
  await page.route('https://static.cloudflareinsights.com/**', route => route.fulfill({ body: '' }));
  await page.route('https://js.stripe.com/**', route => route.fulfill({ contentType: 'text/javascript', body: stripeDouble }));
  await page.route('https://api.vozen.org/**', async route => {
    const request = route.request();
    if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers });
    const path = new URL(request.url()).pathname;
    if (!path.startsWith('/api/billing/')) {
      return route.fulfill({ headers, json: {
        user: { id: '323456789012345678', username: 'QA' }, plus: { active: false }, pass: { active: false, servers: [] },
      } });
    }
    const body = request.postDataJSON();
    requests.push({ path, body });
    const { status = 200, json } = await reply(path, body);
    return route.fulfill({ status, headers, json });
  });
  return requests;
}
