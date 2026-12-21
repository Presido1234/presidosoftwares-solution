/* Account page: visitor registration, sign-in, owner verification and role display. */
(function () {
  "use strict";

  function togglePassword(id) {
    const input = document.getElementById(id);
    if (input.type === "password") {
      input.type = "text";
    } else {
      input.type = "password";
    }
  }

  const AUTH_ENDPOINT = "/api/auth";

  function byId(id) { return document.getElementById(id); }

  function setStatus(id, message, type) {
    const box = byId(id);
    if (!box) return;
    box.textContent = message || "";
    box.className = "form-status" + (type ? " " + type : "");
  }

  async function request(action, payload) {
    const response = await fetch(AUTH_ENDPOINT, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "same-origin",
      body: JSON.stringify(Object.assign({ action: action }, payload || {}))
    });
    const data = await response.json().catch(function () { return {}; });
    return { ok: response.ok, data: data };
  }

  function safeNext() {
    const next = new URLSearchParams(window.location.search).get("next") || "";
    return /^[A-Za-z0-9_-]+\.html(?:#[A-Za-z0-9_-]+)?$/.test(next) ? next : "";
  }

  function maybeRedirect(user) {
    const next = safeNext();
    if (next && user && user.role === "admin") window.location.href = next;
  }

  function showSignedOut() {
    byId("signed-out-panel").hidden = false;
    byId("verify-panel").hidden = true;
    byId("signed-in-panel").hidden = true;
  }

  function showVerify(email, message, devCode) {
    byId("signed-out-panel").hidden = true;
    byId("verify-panel").hidden = false;
    byId("signed-in-panel").hidden = true;
    byId("verify-email").value = email || "";
    byId("verify-message").textContent =
      (message || "Enter the verification code sent to your email address.") +
      (devCode ? " Local development code: " + devCode : "");
    setStatus("verify-status", "", "");
    setStatus("resend-status", "", "");
  }

  function renderUser(user) {
    if (!user) {
      showSignedOut();
      return;
    }
    byId("signed-out-panel").hidden = true;
    byId("verify-panel").hidden = true;
    byId("signed-in-panel").hidden = false;
    byId("account-name").textContent = user.name || "there";
    byId("account-email").textContent = user.email || "";
    byId("account-role").textContent = user.role === "admin" ? "Owner admin" : "Visitor";
    byId("account-verified").textContent = user.emailVerified ? "Email verified" : "Email not verified";
    byId("admin-link").hidden = user.role !== "admin";
    maybeRedirect(user);
  }

  function values(form) {
    return {
      name: form.elements.name ? form.elements.name.value.trim() : "",
      email: form.elements.email ? form.elements.email.value.trim() : "",
      password: form.elements.password ? form.elements.password.value : "",
      code: form.elements.code ? form.elements.code.value.trim() : ""
    };
  }

  function init() {
    showSignedOut();

    fetch(AUTH_ENDPOINT + "?action=me", { credentials: "same-origin", cache: "no-store" })
      .then(function (response) { return response.ok ? response.json() : null; })
      .then(function (data) { renderUser(data && data.ok ? data.user : null); })
      .catch(function () { showSignedOut(); });

    byId("signup-form").addEventListener("submit", async function (event) {
      event.preventDefault();
      setStatus("signup-status", "Creating your account…", "");
      try {
        const result = await request("signup", values(this));
        if (result.ok && result.data.ok) {
          if (result.data.requiresVerification) {
            showVerify(result.data.user && result.data.user.email, "We sent a verification code to your email.", result.data.devCode);
            return;
          }
          setStatus("signup-status", "Account created. Welcome!", "success");
          renderUser(result.data.user);
          return;
        }
        setStatus("signup-status", result.data.message || "Could not create the account.", "error");
      } catch (error) {
        setStatus("signup-status", "The account service is unavailable right now.", "error");
      }
    });

    byId("login-form").addEventListener("submit", async function (event) {
      event.preventDefault();
      setStatus("login-status", "Signing in…", "");
      try {
        const result = await request("login", values(this));
        if (result.ok && result.data.ok) {
          setStatus("login-status", "Signed in.", "success");
          renderUser(result.data.user);
          return;
        }
        if (result.data.error === "not_verified") {
          showVerify(values(this).email, "Please verify your email before signing in.");
          return;
        }
        setStatus("login-status", result.data.message || "Could not sign in.", "error");
      } catch (error) {
        setStatus("login-status", "The account service is unavailable right now.", "error");
      }
    });

    byId("verify-form").addEventListener("submit", async function (event) {
      event.preventDefault();
      setStatus("verify-status", "Checking your code…", "");
      try {
        const result = await request("verify", values(this));
        if (result.ok && result.data.ok) {
          setStatus("verify-status", "Email verified. Signing you in…", "success");
          renderUser(result.data.user);
          return;
        }
        setStatus("verify-status", result.data.message || "That code was not accepted.", "error");
      } catch (error) {
        setStatus("verify-status", "The account service is unavailable right now.", "error");
      }
    });

    byId("resend-code").addEventListener("click", async function () {
      const email = byId("verify-email").value.trim();
      if (!email) {
        setStatus("resend-status", "Enter your email address first.", "error");
        return;
      }
      setStatus("resend-status", "Sending a new code…", "");
      try {
        const result = await request("resend", { email: email });
        setStatus("resend-status", result.data.message || "If that account needs verification, a new code has been sent.", result.ok ? "success" : "error");
        if (result.data.devCode) {
          byId("verify-message").textContent = "Local development code: " + result.data.devCode;
        }
      } catch (error) {
        setStatus("resend-status", "The account service is unavailable right now.", "error");
      }
    });

    byId("logout-button").addEventListener("click", async function () {
      try {
        await request("logout", {});
      } catch (error) {
        /* Clear the panel even if the service is unavailable. */
      }
      setStatus("account-status", "You have signed out.", "success");
      renderUser(null);
    });
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
