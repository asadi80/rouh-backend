
import "dotenv/config";
import crypto from "node:crypto";
import nodemailer from "nodemailer";

const CPANEL_HOST = process.env.CPANEL_HOST;
const CPANEL_USERNAME = process.env.CPANEL_USERNAME;
const CPANEL_API_TOKEN = process.env.CPANEL_API_TOKEN;
const EMAIL_DOMAIN = process.env.CPANEL_EMAIL_DOMAIN || "rouh.ly";
const EMAIL_QUOTA = Number(process.env.CPANEL_EMAIL_QUOTA || 1024);

// Generate a shorter, secure 14-character password.
function generatePassword() {
  const upper = "ABCDEFGHJKLMNPQRSTUVWXYZ";
  const lower = "abcdefghijkmnopqrstuvwxyz";
  const numbers = "23456789";
  const symbols = "!@#$%&*";

  const all = upper + lower + numbers + symbols;

  const password = [
    upper[crypto.randomInt(upper.length)],
    lower[crypto.randomInt(lower.length)],
    numbers[crypto.randomInt(numbers.length)],
    symbols[crypto.randomInt(symbols.length)],
  ];

  while (password.length < 14) {
    password.push(all[crypto.randomInt(all.length)]);
  }

  // Shuffle characters securely.
  for (let i = password.length - 1; i > 0; i--) {
    const j = crypto.randomInt(i + 1);
    [password[i], password[j]] = [password[j], password[i]];
  }

  return password.join("");
}

// Create email using the doctor's English name only.
// Example: Ahmed Mohamed -> ahmed.mohamed
function makeEmailName(name) {
  const emailName = String(name || "")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ".")
    .replace(/^\.+|\.+$/g, "")
    .replace(/\.{2,}/g, ".")
    .slice(0, 64);

  if (!emailName) {
    throw new Error(
      "A valid English doctor name is required to create the clinic email."
    );
  }

  return emailName;
}

function getTransporter() {
  const required = ["SMTP_HOST", "SMTP_USER", "SMTP_PASS"];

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
    throw new Error("Missing cPanel email configuration.");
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

  const subject = "بيانات البريد الإلكتروني الخاص بك - مصحة روح";

  const text = `مرحباً د. ${doctorName}،

يسعدنا إبلاغك بأنه تم إنشاء بريدك الإلكتروني الرسمي الخاص بمصحة روح بنجاح.

بيانات البريد الإلكتروني:

البريد الإلكتروني: ${clinicEmail}
كلمة المرور الأولية: ${password}

يمكنك تسجيل الدخول إلى بريدك الإلكتروني من خلال الرابط التالي:
https://rouh.ly:2096

يرجى الاحتفاظ ببيانات الدخول بسرية وعدم مشاركتها مع أي شخص.
ننصحك بتغيير كلمة المرور الأولية بعد تسجيل الدخول.

مع أطيب التحيات،
إدارة مصحة روح`;

  const html = `
    <div dir="rtl" style="
      font-family: Arial, Tahoma, sans-serif;
      line-height: 2;
      color: #333;
      max-width: 600px;
      margin: auto;
      text-align: right;
    ">
      <h2 style="color: #27665d;">مرحباً د. ${escapeHtml(doctorName)}،</h2>

      <p>
        يسعدنا إبلاغك بأنه تم إنشاء بريدك الإلكتروني الرسمي
        الخاص بمصحة روح بنجاح.
      </p>

      <h3>بيانات البريد الإلكتروني:</h3>

      <div style="
        background: #f5f8f7;
        padding: 18px;
        border-radius: 10px;
        border: 1px solid #e0e8e5;
      ">
        <p>
          <strong>البريد الإلكتروني:</strong><br>
          <span dir="ltr">${escapeHtml(clinicEmail)}</span>
        </p>

        <p>
          <strong>كلمة المرور الأولية:</strong><br>
          <span dir="ltr" style="
            font-size: 18px;
            font-weight: bold;
            letter-spacing: 1px;
          ">${escapeHtml(password)}</span>
        </p>
      </div>

      <p>
        يرجى الاحتفاظ ببيانات الدخول بسرية وعدم مشاركتها مع أي شخص.
        ننصحك بتغيير كلمة المرور الأولية بعد تسجيل الدخول.
      </p>

      <p style="margin-top: 30px;">
        مع أطيب التحيات،<br>
        <strong>إدارة مصحة روح</strong>
      </p>
    </div>
  `;

  await transporter.sendMail({
    from: process.env.SMTP_FROM || process.env.SMTP_USER,
    to: personalEmail,
    subject,
    text,
    html,
  });
}

function escapeHtml(value) {
  return String(value || "").replace(/[&<>"']/g, (character) => {
    const entities = {
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#039;",
    };

    return entities[character];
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

  // No doctor ID or numbers are added to the email address.
  const emailName = makeEmailName(englishName || doctorName);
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
