import User from "../model/user.model.js";
import bcrypt from "bcryptjs";
import PendingRegistration from "../model/pendingRegistration.model.js";
import { generateOTP, hashOTP, verifyOTP } from "../utils/otp.js";
import { sendVerificationEmail } from "../utils/email.js";

// SIGN UP
export const signUp = async (req, res, next) => {
  try {
    const { fullName, email, number, password } = req.body;

    if (!fullName || !email || !number || !password) {
      return res.status(400).json({
        success: false,
        message: "All registration fields are required.",
      });
    }

    if (
      typeof fullName !== "string" ||
      fullName.trim().length < 2 ||
      fullName.trim().length > 50
    ) {
      return res.status(400).json({
        success: false,
        message: "Full name must contain between 2 and 50 characters.",
      });
    }

    if (
      typeof email !== "string" ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())
    ) {
      return res.status(400).json({
        success: false,
        message: "Please provide a valid email address.",
      });
    }

    if (typeof number !== "string" || !/^\+?[0-9]{7,15}$/.test(number.trim())) {
      return res.status(400).json({
        success: false,
        message: "Please provide a valid phone number.",
      });
    }

    if (
      typeof password !== "string" ||
      password.length < 8 ||
      Buffer.byteLength(password, "utf8") > 72
    ) {
      return res.status(400).json({
        success: false,
        message: "Password must contain between 8 and 72 bytes.",
      });
    }

    const normalizedEmail = email.trim().toLowerCase();
    const normalizedNumber = number.trim();
    const normalizedName = fullName.trim();

    // Remove expired pending registrations.
    await PendingRegistration.deleteMany({
      expiresAt: { $lte: new Date() },
    });

    const existingUser = await User.findOne({
      $or: [{ email: normalizedEmail }, { number: normalizedNumber }],
    });

    if (existingUser) {
      return res.status(409).json({
        success: false,
        message: "Email or phone number is already registered.",
      });
    }

    const existingPending = await PendingRegistration.findOne({
      $or: [{ email: normalizedEmail }, { number: normalizedNumber }],
    });

    if (existingPending) {
      return res.status(409).json({
        success: false,
        message: "A registration is already pending.",
      });
    }

    const hashedPassword = await bcrypt.hash(password, 10);

    const otp = generateOTP();
    const now = new Date();

    await PendingRegistration.create({
      fullName: normalizedName,
      email: normalizedEmail,
      number: normalizedNumber,
      password: hashedPassword,
      otpHash: hashOTP(otp),
      otpExpiresAt: new Date(now.getTime() + 5 * 60 * 1000),
      lastSentAt: now,
      expiresAt: new Date(now.getTime() + 30 * 60 * 1000),
    });

    try {
      await sendVerificationEmail(normalizedEmail, normalizedName, otp);
    } catch (emailError) {
      await PendingRegistration.deleteOne({
        email: normalizedEmail,
      });

      throw emailError;
    }

    return res.status(200).json({
      success: true,
      message: "Verification code sent to your email.",
      data: {
        email: normalizedEmail,
      },
    });
  } catch (err) {
    if (err.code === 11000) {
      return res.status(409).json({
        success: false,
        message: "Email or phone number is already in use.",
      });
    }

    next(err);
  }
};

// SIGN IN WITH EMAIL AND PASSWORD
export const signIn = async (req, res, next) => {
  try {
    const { email, password } = req.body;

    if (
      typeof email !== "string" ||
      typeof password !== "string" ||
      !email.trim() ||
      !password
    ) {
      return res.status(400).json({
        success: false,
        message: "Email and password are required.",
      });
    }

    const normalizedEmail = email.trim().toLowerCase();

    const user = await User.findOne({
      email: normalizedEmail,
    }).select("+password");

    // Check whether registration is still pending.
    if (!user) {
      const pending = await PendingRegistration.findOne({
        email: normalizedEmail,
        expiresAt: { $gt: new Date() },
      });

      if (pending) {
        return res.status(403).json({
          success: false,
          message: "Please verify your email before signing in.",
        });
      }

      return res.status(401).json({
        success: false,
        message: "Invalid email or password.",
      });
    }

    if (!user.password) {
      return res.status(401).json({
        success: false,
        message: "Invalid email or password.",
      });
    }

    const isPassword = await bcrypt.compare(password, user.password);

    if (!isPassword) {
      return res.status(401).json({
        success: false,
        message: "Invalid email or password.",
      });
    }

    if (!user.emailVerified) {
      return res.status(403).json({
        success: false,
        message: "Please verify your email before signing in.",
      });
    }

    req.session.regenerate((error) => {
      if (error) return next(error);

      req.session.userId = user._id.toString();
      req.session.authProvider = user.authProvider;

      req.session.save((saveError) => {
        if (saveError) return next(saveError);

        return res.status(200).json({
          success: true,
          message: "User signed in successfully.",
          data: {
            user: {
              id: user._id,
              fullName: user.fullName,
              email: user.email,
              number: user.number,
              emailVerified: user.emailVerified,
              phoneVerified: user.phoneVerified,
              authProvider: user.authProvider,
            },
          },
        });
      });
    });
  } catch (error) {
    next(error);
  }
};

// VERIFY EMAIL
export const verifyEmail = async (req, res, next) => {
  try {
    const { email, otp } = req.body;

    if (
      typeof email !== "string" ||
      typeof otp !== "string" ||
      !/^\d{6}$/.test(otp)
    ) {
      return res.status(400).json({
        success: false,
        message: "A valid email and six-digit verification code are required.",
      });
    }

    const normalizedEmail = email.trim().toLowerCase();

    const pending = await PendingRegistration.findOne({
      email: normalizedEmail,
    });

    if (!pending) {
      return res.status(404).json({
        success: false,
        message: "Registration not found or expired.",
      });
    }

    const now = new Date();

    if (pending.expiresAt <= now || pending.otpExpiresAt <= now) {
      await PendingRegistration.deleteOne({
        _id: pending._id,
      });

      return res.status(400).json({
        success: false,
        message: "Verification code has expired. Please register again.",
      });
    }

    if (pending.verificationClaimedAt) {
      return res.status(409).json({
        success: false,
        message: "This registration is already being verified.",
      });
    }

    if (pending.attempts >= 5) {
      await PendingRegistration.deleteOne({
        _id: pending._id,
      });

      return res.status(429).json({
        success: false,
        message: "Too many incorrect attempts. Please register again.",
      });
    }

    if (!verifyOTP(otp, pending.otpHash)) {
      // Increment attempts atomically.
      const updated = await PendingRegistration.findOneAndUpdate(
        {
          _id: pending._id,
          verificationClaimedAt: null,
          otpHash: pending.otpHash,
          attempts: { $lt: 5 },
        },
        {
          $inc: { attempts: 1 },
        },
        { new: true },
      );

      if (!updated) {
        return res.status(409).json({
          success: false,
          message: "Verification request could not be processed.",
        });
      }

      return res.status(400).json({
        success: false,
        message: "Invalid verification code.",
        attemptsRemaining: Math.max(0, 5 - updated.attempts),
      });
    }

    // ATOMIC CLAIM:
    // Only one simultaneous request can claim this registration.
    const claimedRegistration = await PendingRegistration.findOneAndUpdate(
      {
        _id: pending._id,
        verificationClaimedAt: null,
        otpHash: pending.otpHash,
        otpExpiresAt: { $gt: new Date() },
        expiresAt: { $gt: new Date() },
        attempts: { $lt: 5 },
      },
      {
        $set: {
          verificationClaimedAt: new Date(),
        },
      },
      {
        new: true,
      },
    );

    if (!claimedRegistration) {
      return res.status(409).json({
        success: false,
        message: "This registration has already been processed.",
      });
    }

    try {
      const newUser = await User.create({
        fullName: claimedRegistration.fullName,
        email: claimedRegistration.email,
        number: claimedRegistration.number,
        password: claimedRegistration.password,
        authProvider: "Local",
        emailVerified: true,
        phoneVerified: false,
      });

      await PendingRegistration.deleteOne({
        _id: claimedRegistration._id,
      });

      return res.status(201).json({
        success: true,
        message: "Email verified and account created successfully.",
        data: {
          user: {
            id: newUser._id,
            fullName: newUser.fullName,
            email: newUser.email,
            number: newUser.number,
            emailVerified: newUser.emailVerified,
            phoneVerified: newUser.phoneVerified,
            authProvider: newUser.authProvider,
          },
        },
      });
    } catch (creationError) {
      // If creation fails, release the claim so a legitimate
      // retry can be attempted. Duplicate errors are handled below.
      await PendingRegistration.updateOne(
        {
          _id: claimedRegistration._id,
          verificationClaimedAt: { $ne: null },
        },
        {
          $set: {
            verificationClaimedAt: null,
          },
        },
      );

      throw creationError;
    }
  } catch (err) {
    if (err.code === 11000) {
      return res.status(409).json({
        success: false,
        message: "Email or phone number is already registered.",
      });
    }

    next(err);
  }
};

// RESEND EMAIL OTP
export const resendEmailOTP = async (req, res, next) => {
  try {
    const { email } = req.body;

    if (typeof email !== "string") {
      return res.status(400).json({
        success: false,
        message: "Valid email is required.",
      });
    }

    const normalizedEmail = email.trim().toLowerCase();

    const pending = await PendingRegistration.findOne({
      email: normalizedEmail,
      expiresAt: { $gt: new Date() },
      verificationClaimedAt: null,
    });

    if (!pending) {
      return res.status(404).json({
        success: false,
        message: "Pending registration not found or expired.",
      });
    }

    const now = new Date();

    if (
      pending.lastSentAt &&
      now.getTime() - pending.lastSentAt.getTime() < 60 * 1000
    ) {
      return res.status(429).json({
        success: false,
        message: "Please wait 60 seconds before requesting another code.",
      });
    }

    if (pending.resendCount >= 3) {
      return res.status(429).json({
        success: false,
        message: "Maximum resend attempts reached. Please register again.",
      });
    }

    const otp = generateOTP();
    const newOtpHash = hashOTP(otp);

    // Send first. Only update the stored OTP if email delivery succeeds.
    await sendVerificationEmail(pending.email, pending.fullName, otp);

    const updated = await PendingRegistration.findOneAndUpdate(
      {
        _id: pending._id,
        otpHash: pending.otpHash,
        verificationClaimedAt: null,
        resendCount: { $lt: 3 },
        lastSentAt: { $lte: new Date(now.getTime() - 60 * 1000) },
      },
      {
        $set: {
          otpHash: newOtpHash,
          otpExpiresAt: new Date(now.getTime() + 5 * 60 * 1000),
          lastSentAt: now,
          attempts: 0,
        },
        $inc: {
          resendCount: 1,
        },
      },
      { new: true },
    );

    if (!updated) {
      return res.status(409).json({
        success: false,
        message: "OTP request could not be processed. Please try again.",
      });
    }

    return res.status(200).json({
      success: true,
      message: "A new verification code has been sent.",
    });
  } catch (err) {
    next(err);
  }
};

// SIGN OUT
export const signOut = (req, res, next) => {
  if (!req.session) {
    return res.status(401).json({
      success: false,
      message: "No active session found.",
    });
  }

  req.session.destroy((error) => {
    if (error) {
      return next(error);
    }

    res.clearCookie("kolocart.sid", {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: process.env.NODE_ENV === "production" ? "none" : "lax",
      path: "/",
    });

    return res.status(200).json({
      success: true,
      message: "Signed out successfully.",
    });
  });
};
