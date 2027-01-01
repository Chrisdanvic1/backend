import express from "express";
import session from "express-session";
import MongoStore from "connect-mongo";
import cors from "cors";

import authRouter from "./routes/auth.routes.js";
import userRouter from "./routes/user.routes.js";
import { common } from "./config/env.js";
import errorMiddleware from "./middleware/error.middleware.js";

import swaggerUi from "swagger-ui-express";
import swaggerDocument from "./config/swagger.js";

const app = express();

// Health check endpoint for uptime monitoring
app.all("/health", (req, res) => {
  if (req.method !== "GET" && req.method !== "HEAD") {
    return res.sendStatus(405);
  }

  res.status(200).json({
    status: "ok",
  });
});

app.set("trust proxy", 1);

const allowedOrigins = [
  common.CLIENT_URL,
  "https://kolo-cart.vercel.app",
  "http://localhost:5173",
].filter(Boolean);

app.use(
  cors({
    origin: allowedOrigins,
    credentials: true,
  }),
);

app.use(express.json());

app.use(
  session({
    name: "kolocart.sid",
    secret: common.SESSION_SECRET,
    resave: false,
    saveUninitialized: false,
    store: MongoStore.create({
      mongoUrl: common.DB_URI,
    }),
    cookie: {
      httpOnly: true,
      secure: common.IS_PRODUCTION,
      sameSite: common.IS_PRODUCTION ? "none" : "lax",
      maxAge: 1000 * 60 * 60 * 24,
    },
  }),
);

app.get("/", (req, res) => {
  res.send("Kolo Cart");
});

app.use(
  "/api/docs",
  swaggerUi.serve,
  swaggerUi.setup(swaggerDocument, {
    swaggerOptions: {
      withCredentials: true,
      persistAuthorization: true,
    },
  }),
);

app.use("/api/v1/auth", authRouter);
app.use("/api/v1/user", userRouter);
app.use(errorMiddleware);

export default app;
