/* Public site content. GET is public; writes require the verified owner account. */
const store = require("../lib/store.js");

const EDITABLE_KEYS = [
  "siteName",
  "heroTitle",
  "heroText",
  "motto",
  "footerTagline",
  "phoneDisplay",
  "phoneLocal",
  "email",
  "address",
  "workingHours",
  "facebook",
  "instagram",
  "linkedin",
  "x",
  "logoDataUrl"
];

function cleanText(value, max) {
  return String(value == null ? "" : value).trim().slice(0, max || 300);
}

module.exports = async function handler(req, res) {
  try {
    if (req.method === "GET") {
      const saved = await store.readJson("content.json", {});
      const content = Object.assign({}, store.DEFAULT_CONTENT, saved);
      return store.json(res, 200, { ok: true, content: content });
    }

    if (req.method === "PUT" || req.method === "POST") {
      const admin = await store.requireAdmin(req, res);
      if (!admin) return;

      const saved = await store.readJson("content.json", {});
      const next = Object.assign({}, store.DEFAULT_CONTENT, saved);
      const body = req.body || {};

      EDITABLE_KEYS.forEach(function (key) {
        if (Object.prototype.hasOwnProperty.call(body, key)) {
          next[key] = key === "logoDataUrl"
            ? cleanText(body[key], 2200000)
            : cleanText(body[key], key === "heroText" ? 2000 : 300);
        }
      });

      next.updatedAt = new Date().toISOString();
      await store.writeJson("content.json", next);
      return store.json(res, 200, { ok: true, content: next });
    }

    return store.json(res, 405, { ok: false, error: "method_not_allowed" });
  } catch (error) {
    console.error("content error:", error);
    const message = error && error.message === "storage_not_configured"
      ? "Online storage is not configured yet."
      : "Could not save content.";
    return store.json(res, 500, { ok: false, error: "server_error", message: message });
  }
};
