
import "dotenv/config";

const host = process.env.CPANEL_HOST;
const username = process.env.CPANEL_USERNAME;
const token = process.env.CPANEL_API_TOKEN;
const domain = process.env.CPANEL_EMAIL_DOMAIN;

if (!host || !username || !token || !domain) {
  console.error("Missing cPanel environment variables.");
  process.exit(1);
}

const url = new URL("/execute/Email/list_pops", host);
url.searchParams.set("domain", domain);

try {
  const response = await fetch(url, {
    headers: {
      Authorization: `cpanel ${username}:${token}`,
    },
  });

  const result = await response.json();

  if (!response.ok || result.status !== 1) {
    console.error("cPanel API test failed:", {
      httpStatus: response.status,
      errors: result.errors,
    });
    process.exit(1);
  }

  console.log("SUCCESS: cPanel API connection works.");
  console.log("Email accounts found:", result.data?.length ?? 0);
} catch (error) {
  console.error("Connection failed:", error.message);
  process.exit(1);
}
