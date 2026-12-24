import crypto from "crypto";
import { common } from "../config/env.js";

export const generateOTP = () => {
  return crypto.randomInt(100000, 1000000).toString();
};

export const hashOTP = (otp) => {
  if (!common.OTP_SECRET || common.OTP_SECRET.length < 32) {
    throw new Error("OTP_SECRET is missing or too short.");
  }

  return crypto
    .createHmac("sha256", common.OTP_SECRET)
    .update(otp)
    .digest("hex");
};

export const verifyOTP = (otp, hashedOTP) => {
  if (
    typeof otp !== "string" ||
    !/^\d{6}$/.test(otp) ||
    typeof hashedOTP !== "string" ||
    !/^[a-f0-9]{64}$/i.test(hashedOTP)
  ) {
    return false;
  }

  const submittedHash = Buffer.from(hashOTP(otp), "hex");
  const storedHash = Buffer.from(hashedOTP, "hex");

  return crypto.timingSafeEqual(submittedHash, storedHash);
};
