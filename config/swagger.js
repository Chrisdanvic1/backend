const swaggerDocument = {
  openapi: "3.0.3",

  info: {
    title: "Kolo Cart API",
    version: "1.0.0",
    description: "Interactive API documentation for the Kolo Cart backend.",
  },

  servers: [
    {
      url: "http://localhost:5500",
      description: "Local development server",
    },
    {
      url: "https://kolocart-backend.onrender.com",
      description: "Production server (Render)",
    },
  ],

  tags: [
    { name: "Authentication", description: "User authentication and sessions" },
    { name: "Users", description: "User profile operations" },
    { name: "General", description: "General API endpoints" },
  ],

  components: {
    securitySchemes: {
      sessionCookie: {
        type: "apiKey",
        in: "cookie",
        name: "kolocart.sid",
        description: "Session cookie created after successful sign-in.",
      },
    },

    schemas: {
      User: {
        type: "object",
        properties: {
          id: { type: "string", example: "65f000000000000000000001" },
          fullName: { type: "string", example: "Victor Obimma" },
          email: { type: "string", example: "user@example.com" },
          number: { type: "string", nullable: true, example: "+2348012345678" },
          emailVerified: { type: "boolean", example: true },
          phoneVerified: { type: "boolean", example: false },
          authProvider: {
            type: "string",
            enum: ["Local", "Google", "Apple"],
          },
        },
      },

      Error: {
        type: "object",
        properties: {
          success: { type: "boolean", example: false },
          message: { type: "string", example: "Something went wrong." },
        },
      },
    },
  },

  paths: {
    "/": {
      get: {
        tags: ["General"],
        summary: "API welcome",
        description: "Checks whether the backend server is responding.",
        responses: {
          200: {
            description: "Server is running.",
            content: {
              "text/html": {
                schema: { type: "string", example: "Kolo Cart" },
              },
            },
          },
        },
      },
    },

    "/api/v1/auth/": {
      get: {
        tags: ["Authentication"],
        summary: "Authentication router check",
        responses: {
          200: {
            description: "Authentication router is working.",
          },
        },
      },
    },

    "/api/v1/auth/sign-up": {
      post: {
        tags: ["Authentication"],
        summary: "Register a new user",
        description:
          "Creates a pending registration and sends a six-digit OTP to the user's email. The account is created after email verification.",
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: ["fullName", "email", "number", "password"],
                properties: {
                  fullName: { type: "string", example: "Victor Obimma" },
                  email: { type: "string", example: "user@example.com" },
                  number: { type: "string", example: "+2348012345678" },
                  password: { type: "string", example: "Password123" },
                },
              },
            },
          },
        },
        responses: {
          200: {
            description: "Verification email sent.",
          },
          400: { description: "Invalid registration details." },
          409: { description: "Email or phone number already registered." },
        },
      },
    },

    "/api/v1/auth/verify-email": {
      post: {
        tags: ["Authentication"],
        summary: "Verify email address",
        description:
          "Verifies the six-digit OTP and creates the user's account.",
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: ["email", "otp"],
                properties: {
                  email: { type: "string", example: "user@example.com" },
                  otp: { type: "string", example: "123456" },
                },
              },
            },
          },
        },
        responses: {
          201: { description: "Email verified and account created." },
          400: { description: "Invalid or expired OTP." },
          404: { description: "Registration not found." },
          429: { description: "Too many incorrect attempts." },
        },
      },
    },

    "/api/v1/auth/resend-email-otp": {
      post: {
        tags: ["Authentication"],
        summary: "Resend verification OTP",
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: ["email"],
                properties: {
                  email: { type: "string", example: "user@example.com" },
                },
              },
            },
          },
        },
        responses: {
          200: { description: "New verification code sent." },
          404: { description: "Pending registration not found." },
          429: { description: "Resend limit reached or cooldown active." },
        },
      },
    },

    "/api/v1/auth/sign-in": {
      post: {
        tags: ["Authentication"],
        summary: "Sign in user",
        description:
          "Authenticates a local account and creates a server-side session.",
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: ["email", "password"],
                properties: {
                  email: { type: "string", example: "user@example.com" },
                  password: { type: "string", example: "Password123" },
                },
              },
            },
          },
        },
        responses: {
          200: {
            description: "User signed in successfully. Session cookie created.",
          },
          401: { description: "Invalid email or password." },
          403: { description: "Email verification required." },
        },
      },
    },

    "/api/v1/auth/me": {
      get: {
        tags: ["Authentication"],
        summary: "Get authenticated user",
        description: "Returns the currently authenticated user's profile.",
        security: [{ sessionCookie: [] }],
        responses: {
          200: {
            description: "Authenticated user retrieved.",
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  properties: {
                    success: { type: "boolean" },
                    message: { type: "string" },
                    data: {
                      type: "object",
                      properties: {
                        user: { $ref: "#/components/schemas/User" },
                      },
                    },
                  },
                },
              },
            },
          },
          401: { description: "Authentication required." },
        },
      },
    },

    "/api/v1/auth/sign-out": {
      post: {
        tags: ["Authentication"],
        summary: "Sign out user",
        description:
          "Destroys the current session and clears the session cookie.",
        security: [{ sessionCookie: [] }],
        responses: {
          200: { description: "Signed out successfully." },
          401: { description: "No active session." },
        },
      },
    },

    "/api/v1/auth/google": {
      get: {
        tags: ["Authentication"],
        summary: "Start Google authentication",
        description:
          "Redirects the browser to Google's OAuth authorization page.",
        responses: {
          302: { description: "Redirect to Google authentication." },
        },
      },
    },

    "/api/v1/auth/google/callback": {
      get: {
        tags: ["Authentication"],
        summary: "Google authentication callback",
        description:
          "Processes Google's OAuth callback and creates an authenticated session.",
        parameters: [
          {
            name: "code",
            in: "query",
            schema: { type: "string" },
          },
          {
            name: "state",
            in: "query",
            schema: { type: "string" },
          },
        ],
        responses: {
          200: { description: "Google sign-in successful." },
          400: { description: "Invalid authentication state." },
          401: { description: "Google account verification failed." },
        },
      },
    },

    "/api/v1/user/{id}": {
      get: {
        tags: ["Users"],
        summary: "Get user by ID",
        description: "Retrieves a user using their MongoDB ObjectId.",
        parameters: [
          {
            name: "id",
            in: "path",
            required: true,
            description: "MongoDB user ObjectId",
            schema: {
              type: "string",
              example: "65f000000000000000000001",
            },
          },
        ],
        responses: {
          200: {
            description: "User retrieved successfully.",
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  properties: {
                    success: { type: "boolean" },
                    message: { type: "string" },
                    data: {
                      type: "object",
                      properties: {
                        _id: { type: "string" },
                        fullName: { type: "string" },
                        email: { type: "string" },
                      },
                    },
                  },
                },
              },
            },
          },
          400: { description: "Invalid user ID." },
          404: { description: "User not found." },
        },
      },
    },
  },
};

export default swaggerDocument;
