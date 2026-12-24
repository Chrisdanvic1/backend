import { rateLimit } from "express-rate-limit";

const createAuthLimiter = (windowMs, limit, message) => {
  return rateLimit({
    windowMs,
    limit,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    message: {
      success: false,
      message,
    },
  });
};

export const signUpLimiter = createAuthLimiter(
  15 * 60 * 1000,
  5,
  "Too many registration attempts. Please try again later.",
);

export const verifyEmailLimiter = createAuthLimiter(
  15 * 60 * 1000,
  5,
  "Too many verification attempts. Please try again later.",
);

export const resendOTPLimiter = createAuthLimiter(
  15 * 60 * 1000,
  3,
  "Too many OTP requests. Please try again later.",
);
