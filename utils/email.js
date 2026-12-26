import { common } from "../config/env.js";

const escapeHTML = (value) => {
  return String(value).replace(/[&<>"']/g, (character) => {
    const entities = {
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;",
    };

    return entities[character];
  });
};

export const sendVerificationEmail = async (email, fullName, otp) => {
  if (
    !common.BREVO_API_KEY ||
    !common.BREVO_SENDER_EMAIL ||
    !common.BREVO_SENDER_NAME
  ) {
    throw new Error("Brevo email configuration is incomplete.");
  }

  const safeName = escapeHTML(fullName);

  let response;

  try {
    console.log("Brevo configuration check:", {
      keyExists: Boolean(common.BREVO_API_KEY),
      keyLength: common.BREVO_API_KEY?.length,
      correctPrefix: common.BREVO_API_KEY?.startsWith("xkeysib-"),
      senderEmail: common.BREVO_SENDER_EMAIL,
    });

    response = await fetch("https://api.brevo.com/v3/smtp/email", {
      method: "POST",
      headers: {
        "api-key": common.BREVO_API_KEY,
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      signal: AbortSignal.timeout(10000),
      body: JSON.stringify({
        sender: {
          name: common.BREVO_SENDER_NAME,
          email: common.BREVO_SENDER_EMAIL,
        },
        to: [
          {
            email,
            name: fullName,
          },
        ],
        subject: "Verify your Kolo Cart email",
        htmlContent: `
          <div style="font-family: Arial, sans-serif; padding: 20px;">
            <h2>Welcome to Kolo Cart!</h2>
            <p>Hello ${safeName},</p>
            <p>Use the verification code below to complete your registration.</p>
            <h1 style="letter-spacing: 8px;">${otp}</h1>
            <p>This code expires in 5 minutes.</p>
            <p>If you did not request this code, you can ignore this email.</p>
          </div>
        `,
        textContent: `Hello ${fullName}, your Kolo Cart verification code is ${otp}. It expires in 5 minutes.`,
      }),
    });
  } catch (error) {
    console.error("Brevo connection failed:", error.message);
    // eslint-disable-next-line preserve-caught-error
    throw new Error("Unable to send verification email.");
  }

  let data = null;

  try {
    data = await response.json();
  } catch {
    // Brevo did not return valid JSON.
  }

  if (!response.ok) {
    console.error("Brevo request failed:", {
      status: response.status,
      response: data,
    });

    throw new Error("Unable to send verification email.");
  }

  return data;
};
