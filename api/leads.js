/* Admin-only access to saved quote requests. */
const store = require("../lib/store.js");

module.exports = async function handler(req, res) {
  try {
    if (req.method !== "GET") {
      return store.json(res, 405, { ok: false, error: "method_not_allowed" });
    }
    const admin = await store.requireAdmin(req, res);
    if (!admin) return;
    const leads = await store.readJson("leads.json", []);
    return store.json(res, 200, { ok: true, leads: Array.isArray(leads) ? leads : [] });
  } catch (error) {
    console.error("leads error:", error);
    return store.json(res, 500, { ok: false, error: "server_error" });
  }
};
