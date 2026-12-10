// Boot smoke (ARCHITECTURE §13.9 "boot without errors or CSP violations", Gate G1). Runs against
// serve-dist with the production `_headers`; the global guards in fixtures.ts fail any test here on
// a console error, page error, CSP violation, foreign request or fallback-font request, and (under
// @smoke) on a document without the CSP header. WP-10 adds the `/resume/` and 404 checks in its own
// spec.
import { expect, test } from './fixtures';
import { museumUrl } from './helpers';

test.describe('smoke', { tag: '@smoke' }, () => {
  test('/ loads with a visible h1 and no guard trips', async ({ page }) => {
    const response = await page.goto(museumUrl('/'));
    expect(response?.status()).toBe(200);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    // Lets late module and font requests finish inside the guarded window.
    await page.waitForLoadState('networkidle');
  });

  test('/resume.pdf is served as a PDF', async ({ request }) => {
    const response = await request.get('/resume.pdf');
    expect(response.status()).toBe(200);
    expect(response.headers()['content-type']).toContain('application/pdf');
  });

  // v1.3 pipeline: Blender models. The log line records whether the host compresses .glb.
  test('a Blender model is served as model/gltf-binary with the models cache rule', async ({
    request,
  }) => {
    const path = '/models/klarup/klarup-foot.glb';
    const response = await request.get(path, { headers: { 'Accept-Encoding': 'gzip, br' } });
    expect(response.status()).toBe(200);
    const headers = response.headers();
    expect(headers['content-type']).toBe('model/gltf-binary');
    expect(headers['cache-control']).toBe('public, max-age=3600, stale-while-revalidate=86400');
    const body = await response.body();
    expect(body.subarray(0, 4).toString('latin1')).toBe('glTF');
    console.log(
      `smoke: ${path} content-type=${headers['content-type']} ` +
        `content-encoding=${headers['content-encoding'] ?? 'none'} ` +
        `content-length=${headers['content-length'] ?? 'chunked'} body=${body.length}`,
    );
  });

  test('the CSP header is present on /', async ({ request }) => {
    const response = await request.get('/');
    expect(response.status()).toBe(200);
    const csp = response.headers()['content-security-policy'];
    expect(csp, 'serve-dist applies dist/_headers (ARCHITECTURE §12.2)').toBeDefined();
    expect(csp).toContain("default-src 'self'");
  });
});
