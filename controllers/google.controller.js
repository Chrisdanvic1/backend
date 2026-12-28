import crypto from "node:crypto";
import { oauth2Client } from "../libs/oauth2Client.js";
import { googleAuthCreds, common } from "../config/env.js";
import User from "../model/user.model.js";

export const googleAuth = (req, res, next) => {
  const state = crypto.randomBytes(32).toString("hex");

  req.session.state = state;

  const authorizationUrl = oauth2Client.generateAuthUrl({
    access_type: "offline",
    scope: ["openid", "email", "profile"],
    state,
    prompt: "select_account",
  });

  req.session.save((error) => {
    if (error) return next(error);

    res.redirect(authorizationUrl);
  });
};

export const googleAuthCallback = async (req, res, next) => {
  try {
    const { code, state, error } = req.query;

    if (error) {
      return res.redirect(
        `${common.CLIENT_URL}/login?error=google_auth_failed`,
      );
    }
    if (!code || !state || state !== req.session.state) {
      console.log("Google OAuth session check:", {
        sessionID: Boolean(req.sessionID),
        sessionExists: Boolean(req.session),
        savedStateExists: Boolean(req.session?.state),
        returnedStateExists: Boolean(state),
        stateMatches: state === req.session?.state,
      });

      if (common.IS_PRODUCTION) {
        return res.redirect(
          `${common.CLIENT_URL}/login?error=google_auth_failed`,
        );
      }

      return res.status(400).json({
        success: false,
        message: "Invalid Google authentication state.",
      });
    }
    delete req.session.state;

    const { tokens } = await oauth2Client.getToken(code);

    if (!tokens.id_token) {
      return res.status(401).json({
        success: false,
        message: "Google did not return an identity token.",
      });
    }

    const ticket = await oauth2Client.verifyIdToken({
      idToken: tokens.id_token,
      audience: googleAuthCreds.CLIENT_ID,
    });

    const payload = ticket.getPayload();

    if (!payload?.sub) {
      return res.status(401).json({
        success: false,
        message: "Could not verify your Google account.",
      });
    }

    const { sub, name, email, email_verified } = payload;

    if (!email || !email_verified) {
      return res.status(401).json({
        success: false,
        message: "A verified Google email is required.",
      });
    }

    const normalizedEmail = email.trim().toLowerCase();

    // Check whether this Google identity is already linked.
    let user = await User.findOne({
      providerId: sub,
    });

    // If not linked, look for an existing account using the email.
    if (!user) {
      const existingUser = await User.findOne({
        email: normalizedEmail,
      });

      if (existingUser) {
        // The account must have a verified email.
        if (!existingUser.emailVerified) {
          return res.status(403).json({
            success: false,
            message: "Please verify your email before linking Google.",
          });
        }

        // Prevent linking an account to a different Google identity.
        if (existingUser.providerId && existingUser.providerId !== sub) {
          return res.status(409).json({
            success: false,
            message: "This account is linked to another Google account.",
          });
        }

        // Atomically link Google to the existing account.
        if (!existingUser.providerId) {
          user = await User.findOneAndUpdate(
            {
              _id: existingUser._id,
              providerId: null,
              emailVerified: true,
            },
            {
              $set: {
                providerId: sub,
              },
            },
            {
              new: true,
              runValidators: true,
            },
          );

          // Another request may have linked it first.
          if (!user) {
            user = await User.findOne({
              providerId: sub,
            });

            if (!user) {
              return res.status(409).json({
                success: false,
                message: "Account linking conflict. Please try again.",
              });
            }
          }
        } else {
          user = existingUser;
        }
      }
    }

    // Create an account only if no existing account was found.
    if (!user) {
      user = await User.create({
        fullName: name?.trim() || "Google User",
        email: normalizedEmail,
        emailVerified: true,
        authProvider: "Google",
        providerId: sub,
        number: null,
        password: null,
        phoneVerified: false,
      });
    }

    // Save the authenticated user's ID in the session.
    req.session.regenerate((regenerateError) => {
      if (regenerateError) return next(regenerateError);

      req.session.userId = user._id.toString();
      req.session.authProvider = user.authProvider;

      req.session.save((sessionError) => {
        if (sessionError) return next(sessionError);

        // Local testing: return JSON
        if (!common.IS_PRODUCTION) {
          return res.status(200).json({
            success: true,
            message: "Google sign-in successful.",
            data: {
              user: {
                id: user._id,
                fullName: user.fullName,
                email: user.email,
                authProvider: user.authProvider,
                phoneVerified: user.phoneVerified,
              },
            },
          });
        }

        // Production: redirect to frontend home
        return res.redirect(`${common.CLIENT_URL}/location`);
      });
    });
  } catch (error) {
    next(error);
  }
};
