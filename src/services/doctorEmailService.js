
import "dotenv/config";
import crypto from "node:crypto";
import nodemailer from "nodemailer";

const CPANEL_HOST = process.env.CPANEL_HOST;
const CPANEL_USERNAME = process.env.CPANEL_USERNAME;
const CPANEL_API_TOKEN = process.env.CPANEL_API_TOKEN;
const EMAIL_DOMAIN = process.env.CPANEL_EMAIL_DOMAIN || "rouh.ly";
const EMAIL_QUOTA = Number(process.env.CPANEL_EMAIL_QUOTA || 1024);

function generatePassword() {
  return `${crypto.randomBytes(24).toString("base64url")}Aa1!`;
}

function makeEmailName(name, doctorId) {
  const namePart = String(name || "")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ".")
    .replace(/^\.+|\.+$/g, "")
    .slice(0, 35);

  return `${namePart || "doctor"}.${doctorId}`;
}

function getTransporter() {
  const required = [
    "SMTP_HOST",
    "SMTP_USER",
    "SMTP_PASS",
  ];

  for (const key of required) {
    if (!process.env[key]) {
      throw new Error(`Missing SMTP configuration: ${key}`);
    }
  }

  return nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT || 465),
    secure: process.env.SMTP_SECURE !== "false",
    auth: {
      user: process.env.SMTP_USER,
      pass: process.env.SMTP_PASS,
    },
  });
}

async function createCpanelMailbox({ emailName, password }) {
  if (!CPANEL_HOST || !CPANEL_USERNAME || !CPANEL_API_TOKEN) {
    throw new Error("Missing cPanel environment configuration.");
  }

  const baseUrl = new URL(CPANEL_HOST);

  if (baseUrl.protocol !== "https:") {
    throw new Error("CPANEL_HOST must use HTTPS.");
  }

  const url = new URL("/execute/UserManager/create_user", baseUrl);

  url.searchParams.set("username", emailName);
  url.searchParams.set("domain", EMAIL_DOMAIN);
  url.searchParams.set("password", password);
  url.searchParams.set("services.email.enabled", "1");
  url.searchParams.set("services.email.quota", String(EMAIL_QUOTA));

  const response = await fetch(url, {
    method: "GET",
    headers: {
      Authorization: `cpanel ${CPANEL_USERNAME}:${CPANEL_API_TOKEN}`,
      Accept: "application/json",
    },
    signal: AbortSignal.timeout(20000),
  });

  const result = await response.json();

  const status = result?.result?.status ?? result?.status;
  const errors = result?.result?.errors ?? result?.errors;

  if (!response.ok || Number(status) !== 1) {
    throw new Error(
      `cPanel mailbox creation failed: ${JSON.stringify(errors || result)}`
    );
  }
}

async function sendDoctorCredentials({
  personalEmail,
  doctorName,
  clinicEmail,
  password,
}) {
  const transporter = getTransporter();

  await transporter.sendMail({
    from: process.env.SMTP_FROM || process.env.SMTP_USER,
    to: personalEmail,
    subject: "Your Rouh Clinic Email Account",
    text: `Hello ${doctorName},

Your Rouh Clinic email account has been created.

Your login details:

Clinic email: ${clinicEmail}
Initial password: ${password}

Webmail:
https://rouh.ly:2096

Please keep these credentials private and change your initial password after your first login.

Regards,
Rouh Clinic`,
  });
}

export async function provisionDoctorMailbox({
  doctorId,
  doctorName,
  englishName,
  personalEmail,
}) {
  if (!personalEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(personalEmail)) {
    throw new Error("A valid doctor's personal email address is required.");
  }

  const emailName = makeEmailName(englishName || doctorName, doctorId);
  const clinicEmail = `${emailName}@${EMAIL_DOMAIN}`;
  const password = generatePassword();

  // First create the mailbox.
  await createCpanelMailbox({
    emailName,
    password,
  });

  // Then send the credentials to the doctor's personal email.
  try {
    await sendDoctorCredentials({
      personalEmail,
      doctorName,
      clinicEmail,
      password,
    });
  } catch (error) {
    // The mailbox already exists. Do not attempt to create it again.
    // The admin will need to reset its password in cPanel if delivery fails.
    error.mailboxCreated = true;
    error.clinicEmail = clinicEmail;
    throw error;
  }

  // Never return the password to the dashboard.
  return {
    clinicEmail,
    emailSent: true,
  };
}
