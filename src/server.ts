import { env } from "./config/env.js";
import app from "./app.js";
import { connectDB } from "./config/db.js";
import { initRedis } from "./config/redis.js";

const startServer = async (): Promise<void> => {
  try {
    if (!env.MONGO_URI) {
      throw new Error("MONGO_URI is missing in .env");
    }
    await connectDB(env.MONGO_URI);
    initRedis();
    app.listen(env.PORT, () => {
      console.log(`api.shikhaibd.com running on http://localhost:${env.PORT}`);
    });
  } catch (error) {
    console.error("Failed to start server:", error);
    process.exit(1);
  }
};

startServer();
