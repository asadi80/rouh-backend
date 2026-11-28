
import "dotenv/config";
import nodemailer from "nodemailer";

const required = [
  "SMTP_HOST",
  "SMTP_USER",
  "SMTP_PASS",
  "TEST_EMAIL_TO",
];

for (const key of required) {
  if (!process.env[key]) {
    console.error(`Missing environment variable: ${key}`);
    process.exit(1);
  }
}

const transporter = nodemailer.createTransport({
  host: process.env.SMTP_HOST,
  port: Number(process.env.SMTP_PORT || 465),
  secure: process.env.SMTP_SECURE !== "false",
  auth: {
    user: process.env.SMTP_USER,
    pass: process.env.SMTP_PASS,
  },
});

try {
  await transporter.verify();
  console.log("SMTP connection successful.");

  const info = await transporter.sendMail({
    from: process.env.SMTP_FROM || process.env.SMTP_USER,
    to: process.env.TEST_EMAIL_TO,
    subject: "Rouhly - Email System Test",
    text: `Hello,

This is a test email from Rouhly Clinic.

Your clinic email system is working correctly.

Regards,
Rouhly Clinic`,
  });

  console.log("Email sent successfully.");
  console.log("Message ID:", info.messageId);
  console.log("Recipient:", process.env.TEST_EMAIL_TO);
} catch (error) {
  console.error("Email test failed:", error.message);
  process.exit(1);
}
