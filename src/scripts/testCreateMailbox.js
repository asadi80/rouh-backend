
import "dotenv/config";
import crypto from "node:crypto";

const host = process.env.CPANEL_HOST;
const username = process.env.CPANEL_USERNAME;
const token = process.env.CPANEL_API_TOKEN;
const domain = process.env.CPANEL_EMAIL_DOMAIN || "rouh.ly";
const quota = process.env.CPANEL_EMAIL_QUOTA || "500";

if (!host || !username || !token) {
  console.error("Missing cPanel environment variables.");
  process.exit(1);
}

const baseUrl = new URL(host);

if (baseUrl.protocol !== "https:") {
  throw new Error("CPANEL_HOST must use HTTPS.");
}

// Unique temporary mailbox name
const mailboxName = `rouhlytest${Date.now()}`;
const email = `${mailboxName}@${domain}`;

// Generate a strong temporary password
const password = `${crypto.randomBytes(24).toString("base64url")}Aa1!`;

const url = new URL("/execute/UserManager/create_user", baseUrl);

url.searchParams.set("username", mailboxName);
url.searchParams.set("domain", domain);
url.searchParams.set("password", password);
url.searchParams.set("services.email.enabled", "1");
url.searchParams.set("services.email.quota", quota);

try {
  const response = await fetch(url, {
    method: "GET",
    headers: {
      Authorization: `cpanel ${username}:${token}`,
      Accept: "application/json",
    },
    signal: AbortSignal.timeout(20000),
  });

  const result = await response.json();

  const status = result?.result?.status ?? result?.status;
  const errors = result?.result?.errors ?? result?.errors;

  if (!response.ok || Number(status) !== 1) {
    console.error("Mailbox creation failed:", errors || result);
    process.exit(1);
  }

  console.log("\nSUCCESS: Temporary mailbox created.");
  console.log("Email:", email);
  console.log("Temporary password:", password);
  console.log("Quota:", quota, "MB");
  console.log("\nSave these credentials temporarily for testing.");
  console.log("Now check the mailbox in cPanel Email Accounts.");

} catch (error) {
  console.error("cPanel request failed:", error.message);
  process.exit(1);
}
