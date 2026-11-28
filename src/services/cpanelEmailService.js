
import crypto from "node:crypto";

const CPANEL_HOST = process.env.CPANEL_HOST;
const CPANEL_USERNAME = process.env.CPANEL_USERNAME;
const CPANEL_API_TOKEN = process.env.CPANEL_API_TOKEN;
const EMAIL_DOMAIN = process.env.CPANEL_EMAIL_DOMAIN || "rouh.ly";
const EMAIL_QUOTA = Number(process.env.CPANEL_EMAIL_QUOTA || 500);

function generatePassword() {
  return `${crypto.randomBytes(24).toString("base64url")}aA1!`;
}

function makeEmailUsername(name, doctorId) {
  const namePart = String(name || "")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ".")
    .replace(/^\.+|\.+$/g, "");

  return `${(namePart || "doctor").slice(0, 35)}.${doctorId}`;
}

async function createDoctorMailbox({ name, doctorId }) {
  if (!CPANEL_HOST || !CPANEL_USERNAME || !CPANEL_API_TOKEN) {
    throw new Error("Missing cPanel environment configuration.");
  }

  const baseUrl = new URL(CPANEL_HOST);

  // CPANEL_HOST should already include :2083.
  if (baseUrl.protocol !== "https:") {
    throw new Error("CPANEL_HOST must use HTTPS.");
  }

  const username = makeEmailUsername(name, doctorId);
  const email = `${username}@${EMAIL_DOMAIN}`;
  const password = generatePassword();

  const url = new URL("/execute/Email/add_pop", baseUrl);

  url.searchParams.set("email", username);
  url.searchParams.set("domain", EMAIL_DOMAIN);
  url.searchParams.set("password", password);
  url.searchParams.set("quota", String(EMAIL_QUOTA));
  url.searchParams.set("send_welcome_email", "0");

  const response = await fetch(url, {
    method: "GET",
    headers: {
      Authorization: `cpanel ${CPANEL_USERNAME}:${CPANEL_API_TOKEN}`,
      Accept: "application/json",
    },
    signal: AbortSignal.timeout(20000),
  });

  if (!response.ok) {
    throw new Error(`cPanel HTTP error: ${response.status}`);
  }

  const result = await response.json();

  if (result?.result?.status !== 1) {
    throw new Error(
      result?.result?.errors?.join(", ") ||
      "cPanel could not create the mailbox."
    );
  }

  return { email, password };
}

export { createDoctorMailbox };
