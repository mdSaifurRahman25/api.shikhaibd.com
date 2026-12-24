import mongoose from "mongoose";
import { env } from "./env.js";

export const connectDB = async (uri: string): Promise<void> => {
  await mongoose.connect(uri, { dbName: env.MONGO_DB_NAME });
  console.log(`MongoDB connected (db: ${env.MONGO_DB_NAME})`);
};