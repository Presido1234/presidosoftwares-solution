/* Accounts: anyone can register; admin rights are bound to the verified owner email. */
const nodeCrypto = require("crypto");
const store = require("../lib/store.js");

const ADMIN_EMAIL = store.ADMIN_EMAIL;
function makeCode() {
  return String(nodeCrypto.randomInt(100000, 1000000));
}

function validEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(email || ""));
}

function safeText(value, max) {
  return String(value || "").trim().slice(0, max || 200);
}

async function handle(req, res) {
  const method = req.method;
  const query = req.query || {};
  const body = req.body || {};
  const action = method === "GET" ? query.action : body.action;

  if (method === "GET" && action === "me") {
    const user = await store.currentUser(req);
    return store.json(res, 200, { ok: true, user: store.publicUser(user) });
  }

  if (method === "GET" && action === "list") {
    const admin = await store.requireAdmin(req, res);
    if (!admin) return;
    const users = await store.getUsers();
    return store.json(res, 200, {
      ok: true,
      users: users.map(store.publicUser).filter(Boolean),
      adminEmail: ADMIN_EMAIL
    });
  }

  if (method === "POST" && action === "signup") {
    const name = safeText(body.name, 100);
    const email = store.normalizeEmail(body.email);
    const password = String(body.password || "");

    if (!name || !validEmail(email) || password.length < 8) {
      return store.json(res, 400, {
        ok: false,
        error: "invalid_details",
        message: "Enter your name, a valid email, and a password of at least 8 characters."
      });
    }

    const users = await store.getUsers();
    if (users.some(function (u) { return u.email === email; })) {
      return store.json(res, 409, {
        ok: false,
        error: "email_exists",
        message: "An account with this email already exists. Please sign in."
      });
    }

    const passwordData = await store.hashPassword(password);
    const isOwner = store.isAdminEmail(email);
    const emailServiceReady = Boolean(process.env.RESEND_API_KEY && process.env.SITE_FROM_EMAIL);
    const createdAt = new Date().toISOString();

    const user = {
      id: nodeCrypto.randomUUID(),
      name: name,
      email: email,
      passwordHash: passwordData.hash,
      salt: passwordData.salt,
      emailVerified: false,
      verificationCode: "",
      verificationExpires: 0,
      createdAt: createdAt
    };

    if (isOwner) {
      if (emailServiceReady) {
        user.verificationCode = makeCode();
        user.verificationExpires = Date.now() + 15 * 60 * 1000;
        const sent = await store.sendEmail(
          email,
          "Verify your PresidoSoftwaresSolution admin email",
          "Your verification code is " + user.verificationCode + "\n\nIt expires in 15 minutes.\n\nWe serve you better.\nPresidoSoftwaresSolution"
        );
        if (!sent) {
          return store.json(res, 503, {
            ok: false,
            error: "verification_email_failed",
            message: "We could not send the owner verification email. Configure email delivery and try again."
          });
        }
      } else {
        return store.json(res, 403, {
          ok: false,
          error: "verification_unavailable",
          message: "Owner verification is not available yet. Configure email delivery and try again."
        });
      }
    } else if (!emailServiceReady) {
      // Visitors can still create an account immediately; they have no admin privileges.
      user.emailVerified = true;
    } else {
      user.verificationCode = makeCode();
      user.verificationExpires = Date.now() + 15 * 60 * 1000;
      await store.sendEmail(
        email,
        "Verify your PresidoSoftwaresSolution account",
        "Your verification code is " + user.verificationCode + "\n\nIt expires in 15 minutes."
      );
    }

    users.push(user);
    await store.saveUsers(users);

    if (user.emailVerified) await store.issueSession(res, user);

    return store.json(res, 200, {
      ok: true,
      user: store.publicUser(user),
      requiresVerification: !user.emailVerified,
      devCode: process.env.VERCEL_ENV === "production" ? undefined : user.verificationCode || undefined
    });
  }

  if (method === "POST" && action === "verify") {
    const email = store.normalizeEmail(body.email);
    const code = String(body.code || "").trim();
    const users = await store.getUsers();
    const user = users.find(function (u) { return u.email === email; });

    if (!user || !user.verificationCode || user.verificationCode !== code) {
      return store.json(res, 400, { ok: false, error: "invalid_code", message: "That code is not correct." });
    }
    if (user.verificationExpires < Date.now()) {
      return store.json(res, 400, { ok: false, error: "expired_code", message: "That code has expired. Please request a new one." });
    }

    user.emailVerified = true;
    user.verificationCode = "";
    user.verificationExpires = 0;
    await store.saveUsers(users);
    await store.issueSession(res, user);
    return store.json(res, 200, { ok: true, user: store.publicUser(user) });
  }

  if (method === "POST" && action === "resend") {
    const email = store.normalizeEmail(body.email);
    if (!email) return store.json(res, 400, { ok: false, error: "email_required" });
    const users = await store.getUsers();
    const user = users.find(function (u) { return u.email === email; });
    if (!user || user.emailVerified) {
      return store.json(res, 200, { ok: true, message: "If that account needs verification, a new code has been sent." });
    }
    if (!(process.env.RESEND_API_KEY && process.env.SITE_FROM_EMAIL)) {
      return store.json(res, 503, { ok: false, error: "email_not_configured", message: "Email delivery is not configured yet." });
    }
    user.verificationCode = makeCode();
    user.verificationExpires = Date.now() + 15 * 60 * 1000;
    await store.saveUsers(users);
    await store.sendEmail(email, "New verification code", "Your new verification code is " + user.verificationCode + ".");
    return store.json(res, 200, {
      ok: true,
      message: "A new code has been sent.",
      devCode: process.env.VERCEL_ENV === "production" ? undefined : user.verificationCode
    });
  }

  if (method === "POST" && action === "login") {
    const email = store.normalizeEmail(body.email);
    const password = String(body.password || "");
    const users = await store.getUsers();
    const user = users.find(function (u) { return u.email === email; });

    if (!user || !(await store.verifyPassword(password, user.salt, user.passwordHash))) {
      return store.json(res, 401, { ok: false, error: "invalid_credentials", message: "Email or password is not correct." });
    }
    if (!user.emailVerified) {
      return store.json(res, 403, { ok: false, error: "not_verified", message: "Please verify your email first." });
    }

    await store.issueSession(res, user);
    return store.json(res, 200, { ok: true, user: store.publicUser(user) });
  }

  if (method === "POST" && action === "logout") {
    store.clearSessionCookie(res);
    return store.json(res, 200, { ok: true });
  }

  return store.json(res, 400, { ok: false, error: "unknown_action" });
}

module.exports = async function handler(req, res) {
  try {
    await handle(req, res);
  } catch (error) {
    console.error("auth error:", error);
    store.json(res, 500, { ok: false, error: "server_error", message: "Something went wrong. Please try again." });
  }
};
