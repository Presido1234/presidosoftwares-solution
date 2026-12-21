/* Public picture slots. GET is public; uploads and resets require the verified owner. */
const { put, del } = require("@vercel/blob");
const store = require("../lib/store.js");

/* Only these slots can be changed. Labels are shown in the admin panel. */
const SLOTS = {
  "project-1": "Portfolio 1 — Clinic Website",
  "project-2": "Portfolio 2 — Retail Store Website",
  "project-3": "Portfolio 3 — Field Service Booking App",
  "project-4": "Portfolio 4 — Staff Check-in App",
  "project-5": "Portfolio 5 — Accounting Software Setup",
  "project-6": "Portfolio 6 — Office Systems & Security",
  "team-1": "Team member 1",
  "team-2": "Team member 2",
  "team-3": "Team member 3",
  "team-4": "Team member 4",
  "story": "About page — team / office photo"
};

const MIME_EXT = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/webp": "webp",
  "image/svg+xml": "svg"
};

const MAX_BYTES = 900 * 1024;

function validSlot(slot) {
  return Object.prototype.hasOwnProperty.call(SLOTS, slot);
}

function parseDataUrl(value) {
  const match = /^data:(image\/(png|jpeg|webp|svg\+xml));base64,([A-Za-z0-9+/=]+)$/.exec(String(value || ""));
  if (!match || !MIME_EXT[match[1]]) return null;
  const buffer = Buffer.from(match[3], "base64");
  if (!buffer.length || buffer.length > MAX_BYTES) return null;
  return { mime: match[1], ext: MIME_EXT[match[1]], buffer: buffer };
}

async function readImages() {
  const saved = await store.readJson("images.json", {});
  return saved && typeof saved === "object" ? saved : {};
}

function publicImage(entry) {
  if (!entry || !entry.url) return null;
  return { url: entry.url, updatedAt: entry.updatedAt || "", type: entry.type || "" };
}

module.exports = async function handler(req, res) {
  try {
    if (req.method === "GET") {
      const saved = await readImages();
      const images = {};
      Object.keys(saved).forEach(function (slot) {
        const entry = publicImage(saved[slot]);
        if (entry) images[slot] = entry;
      });
      return store.json(res, 200, { ok: true, images: images, slots: SLOTS });
    }

    if (req.method === "POST") {
      const admin = await store.requireAdmin(req, res);
      if (!admin) return;
      if (!store.storageConfigured()) {
        return store.json(res, 500, {
          ok: false,
          error: "storage_not_configured",
          message: "Online storage is not configured yet."
        });
      }

      const body = req.body || {};
      const slot = String(body.slot || "");
      if (!validSlot(slot)) {
        return store.json(res, 400, { ok: false, error: "invalid_slot", message: "That picture slot does not exist." });
      }
      const image = parseDataUrl(body.dataUrl);
      if (!image) {
        return store.json(res, 400, {
          ok: false,
          error: "invalid_image",
          message: "Choose a PNG, JPG, WebP or SVG image under 900 KB."
        });
      }

      const blob = await put("images/" + slot + "." + image.ext, image.buffer, {
        access: "public",
        contentType: image.mime,
        allowOverwrite: true,
        addRandomSuffix: false,
        cacheControlMaxAge: 31536000
      });

      const saved = await readImages();
      const entry = {
        url: blob.url,
        pathname: blob.pathname,
        type: image.mime,
        updatedAt: new Date().toISOString(),
        updatedBy: admin.email
      };
      saved[slot] = entry;
      await store.writeJson("images.json", saved);

      return store.json(res, 200, { ok: true, image: publicImage(entry), slot: slot });
    }

    if (req.method === "DELETE") {
      const admin = await store.requireAdmin(req, res);
      if (!admin) return;
      if (!store.storageConfigured()) {
        return store.json(res, 500, {
          ok: false,
          error: "storage_not_configured",
          message: "Online storage is not configured yet."
        });
      }

      const slot = String((req.body && req.body.slot) || req.query.slot || "");
      if (!validSlot(slot)) {
        return store.json(res, 400, { ok: false, error: "invalid_slot", message: "That picture slot does not exist." });
      }

      const saved = await readImages();
      const previous = saved[slot];
      delete saved[slot];
      await store.writeJson("images.json", saved);

      if (previous && previous.url) {
        try { await del(previous.url); } catch (error) { /* Map is already reset. */ }
      }

      return store.json(res, 200, { ok: true, slot: slot, message: "Default image restored." });
    }

    return store.json(res, 405, { ok: false, error: "method_not_allowed" });
  } catch (error) {
    console.error("images error:", error);
    const message = error && error.message === "storage_not_configured"
      ? "Online storage is not configured yet."
      : "Could not save the picture.";
    return store.json(res, 500, { ok: false, error: "server_error", message: message });
  }
};
