import app from "./app.js";
import { common } from "./config/env.js";
import connectToDatabse from "./mongodb/mongodb.js";

const PORT = common.PORT || 5500;

const startServer = async () => {
  try {
    await connectToDatabse();

    app.listen(PORT, () => {
      console.log(`Server working at port ${PORT}`);
    });
  } catch (error) {
    console.error("Server startup failed:", error.message);
    process.exit(1);
  }
};

startServer();
