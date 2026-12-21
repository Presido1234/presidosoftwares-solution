/* Shared server-side helpers: private storage, accounts, sessions and email. */
const { list, put, get } = require("@vercel/blob");
const nodeCrypto = require("crypto");
const webCrypto = nodeCrypto.webcrypto;

const ADMIN_EMAIL = "olobadeidowu001@gmail.com";
const SESSION_COOKIE = "ps_session";
const SESSION_MAX_AGE = 60 * 60 * 24 * 7; // 7 days
const encoder = new TextEncoder();

const DEFAULT_CONTENT = {
  siteName: "PresidoSoftwaresSolution",
  heroTitle: "We serve you better.",
  heroText:
    "At PresidoSoftwaresSolution, we build the digital tools your business needs — fast websites, useful apps, and reliable software installations — with clear pricing and support that stays with you.",
  motto: "We serve you better.",
  footerTagline: "Websites, apps, and software installations.",
  phoneDisplay: "+234 813 939 0725",
  phoneLocal: "08139390725",
  email: "info@presidosoftwaressolution.com",
  address: "Abeokuta, Ogun State, Nigeria",
  workingHours: "Monday – Friday, business hours",
  facebook: "https://facebook.com/yourpage",
  instagram: "https://instagram.com/yourpage",
  linkedin: "https://linkedin.com/company/yourpage",
  x: "https://x.com/yourhandle",
  logoDataUrl: "",
  updatedAt: ""
};

const DEFAULT_PRODUCTS = [
  {
    id: "starter-website",
    name: "Website Development",
    description: "A fast, mobile-friendly website that explains your business and brings in enquiries.",
    price: "From ₦150,000",
    category: "websites",
    active: true
  },
  {
    id: "business-app",
    name: "App Development",
    description: "A practical Android or iOS app built around the way your business works.",
    price: "Let's discuss",
    category: "apps",
    active: true
  },
  {
    id: "software-install",
    name: "Software Installation",
    description: "Installation, configuration, security checks, training and ongoing support.",
    price: "From ₦25,000 / month",
    category: "installations",
    active: true
  }
];

function normalizeEmail(value) {
  return String(value || "").trim().toLowerCase();
}

function isAdminEmail(email) {
  return normalizeEmail(email) === ADMIN_EMAIL;
}

function storageConfigured() {
  return Boolean(process.env.BLOB_READ_WRITE_TOKEN);
}

function sessionSecret() {
  return process.env.SESSION_SECRET || "presido-local-dev-secret-change-me";
}

function json(res, status, data) {
  res.status(status).json(data);
}

function b64url(input) {
  return Buffer.from(input).toString("base64url");
}

function fromB64url(input) {
  return Buffer.from(String(input), "base64url").toString("utf8");
}

/* ------------------------------ Blob JSON ------------------------------ */
async function readPath(pathname, fallback) {
  if (!storageConfigured()) return fallback;
  try {
    const listed = await list({ prefix: pathname });
    const blob = listed.blobs.find(function (b) { return b.pathname === pathname; });
    if (!blob) return fallback;
    const object = await get(pathname, { access: "private" });
    if (!object || !object.stream) return fallback;
    const text = await new Response(object.stream).text();
    return text ? JSON.parse(text) : fallback;
  } catch (error) {
    console.error("readPath " + pathname + ":", error);
    return fallback;
  }
}

async function writePath(pathname, value) {
  if (!storageConfigured()) throw new Error("storage_not_configured");
  await put(pathname, JSON.stringify(value), {
    access: "private",
    contentType: "application/json",
    allowOverwrite: true,
    cacheControlMaxAge: 60
  });
}

async function readJson(name, fallback) {
  return readPath(`data/${name}`, fallback);
}

async function writeJson(name, value) {
  return writePath(`data/${name}`, value);
}

/* ---------------------------- Passwords -------------------------------- */
async function hashPassword(password, salt) {
  const saltBytes = salt ? Buffer.from(salt, "base64url") : webCrypto.getRandomValues(new Uint8Array(16));
  const key = await webCrypto.subtle.importKey(
    "raw",
    encoder.encode(String(password)),
    "PBKDF2",
    false,
    ["deriveBits"]
  );
  const bits = await webCrypto.subtle.deriveBits(
    { name: "PBKDF2", hash: "SHA-256", salt: saltBytes, iterations: 120000 },
    key,
    256
  );
  return {
    salt: Buffer.from(saltBytes).toString("base64url"),
    hash: b64url(Buffer.from(bits))
  };
}

async function verifyPassword(password, salt, expected) {
  try {
    const result = await hashPassword(password, salt);
    const a = Buffer.from(result.hash);
    const b = Buffer.from(expected);
    return a.length === b.length && nodeCrypto.timingSafeEqual(a, b);
  } catch (error) {
    return false;
  }
}

/* ----------------------------- Sessions -------------------------------- */
async function hmac(value) {
  const key = await webCrypto.subtle.importKey(
    "raw",
    encoder.encode(sessionSecret()),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const signature = await webCrypto.subtle.sign("HMAC", key, encoder.encode(value));
  return b64url(Buffer.from(signature));
}

async function signSession(payload) {
  const data = b64url(JSON.stringify(payload));
  return data + "." + (await hmac(data));
}

async function verifySession(token) {
  if (!token || token.indexOf(".") === -1) return null;
  const parts = token.split(".");
  const expected = await hmac(parts[0]);
  const a = Buffer.from(parts[1]);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !nodeCrypto.timingSafeEqual(a, b)) return null;
  try {
    const payload = JSON.parse(fromB64url(parts[0]));
    if (!payload.exp || payload.exp < Math.floor(Date.now() / 1000)) return null;
    return payload;
  } catch (error) {
    return null;
  }
}

function parseCookies(req) {
  const result = {};
  const header = req.headers.cookie || "";
  header.split(";").forEach(function (part) {
    const index = part.indexOf("=");
    if (index === -1) return;
    const key = part.slice(0, index).trim();
    const value = part.slice(index + 1).trim();
    if (key) result[key] = decodeURIComponent(value);
  });
  return result;
}

function setSessionCookie(res, token) {
  const secure = process.env.VERCEL_ENV === "production" ? "; Secure" : "";
  res.setHeader(
    "Set-Cookie",
    `${SESSION_COOKIE}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${SESSION_MAX_AGE}${secure}`
  );
}

function clearSessionCookie(res) {
  const secure = process.env.VERCEL_ENV === "production" ? "; Secure" : "";
  res.setHeader(
    "Set-Cookie",
    `${SESSION_COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${secure}`
  );
}

/* ------------------------------- Users --------------------------------- */
function publicUser(user) {
  if (!user) return null;
  const role = user.emailVerified && isAdminEmail(user.email) ? "admin" : "user";
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    emailVerified: Boolean(user.emailVerified),
    role: role,
    createdAt: user.createdAt
  };
}

async function getUsers() {
  return readJson("users.json", []);
}

async function saveUsers(users) {
  await writeJson("users.json", users);
}

async function currentUser(req) {
  const token = parseCookies(req)[SESSION_COOKIE];
  const session = await verifySession(token);
  if (!session || !session.uid) return null;
  const users = await getUsers();
  const user = users.find(function (u) { return u.id === session.uid; });
  return user || null;
}

async function requireAdmin(req, res) {
  const user = await currentUser(req);
  const safe = publicUser(user);
  if (!safe) {
    json(res, 401, { ok: false, error: "sign_in_required", message: "Please sign in first." });
    return null;
  }
  if (safe.role !== "admin") {
    json(res, 403, { ok: false, error: "admin_only", message: "This area is only available to the account owner." });
    return null;
  }
  return user;
}

async function issueSession(res, user) {
  const now = Math.floor(Date.now() / 1000);
  const token = await signSession({
    uid: user.id,
    email: user.email,
    iat: now,
    exp: now + SESSION_MAX_AGE
  });
  setSessionCookie(res, token);
}

/* -------------------------------- Email -------------------------------- */
async function sendEmail(to, subject, text) {
  const key = process.env.RESEND_API_KEY;
  const from = process.env.SITE_FROM_EMAIL;
  if (!key || !from || !to) return false;
  try {
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: "Bearer " + key,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({ from: from, to: [to], subject: subject, text: text })
    });
    return response.ok;
  } catch (error) {
    console.error("sendEmail:", error);
    return false;
  }
}

module.exports = {
  ADMIN_EMAIL,
  DEFAULT_CONTENT,
  DEFAULT_PRODUCTS,
  SESSION_COOKIE,
  b64url,
  clearSessionCookie,
  currentUser,
  getUsers,
  hashPassword,
  isAdminEmail,
  issueSession,
  json,
  normalizeEmail,
  publicUser,
  readJson,
  readPath,
  requireAdmin,
  saveUsers,
  sendEmail,
  setSessionCookie,
  signSession,
  storageConfigured,
  verifyPassword,
  writeJson,
  writePath
};
