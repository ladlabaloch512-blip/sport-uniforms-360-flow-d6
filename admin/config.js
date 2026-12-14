/* Sport Uniforms 360 admin configuration.
 *
 * mode: "preview"  -> static preview. Data lives in this browser
 *                     (localStorage + IndexedDB for uploaded images),
 *                     seeded from ../data/seed.json on first run.
 *       "api"      -> production. Talks to the PHP backend in
 *                     ../../backend/ (session login, CSRF, MySQL).
 *                     Set apiBase to the deployed api.php URL.
 */
window.SU360_ADMIN_CONFIG = {
  mode: "preview",
  apiBase: "../../backend/api.php",
  seedUrl: "../data/seed.json",
  storefrontUrl: "../index.html"
};
