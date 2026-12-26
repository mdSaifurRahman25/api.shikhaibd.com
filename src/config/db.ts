import mongoose from "mongoose";
import { env } from "./env.js";

export const connectDB = async (uri: string): Promise<void> => {
  await mongoose.connect(uri, {
    dbName: env.MONGO_DB_NAME,
    maxPoolSize: env.MONGO_MAX_POOL_SIZE,
    minPoolSize: 5,
    serverSelectionTimeoutMS: 5000,
    socketTimeoutMS: 45000,
  });
  console.log(
    `MongoDB connected (db: ${env.MONGO_DB_NAME}, pool: ${env.MONGO_MAX_POOL_SIZE})`
  );

  // Migrate legacy global unique `email_1` index -> compound `{ email: 1, tenantScope: 1 }`
  try {
    const usersCol = mongoose.connection.collection("users");
    const indexes = await usersCol.indexes();
    const legacyEmailUnique = indexes.find(
      (idx) => idx.name === "email_1" && idx.unique === true
    );
    if (legacyEmailUnique) {
      await usersCol.dropIndex("email_1");
      console.log("Dropped legacy global unique email_1 index");
    }
    // Backfill tenantScope for existing documents that predate multi-tenant scoping
    await usersCol.updateMany(
      { tenantScope: { $exists: false } },
      [
        {
          $set: {
            tenantScope: {
              $cond: [
                { $ifNull: ["$tenantInstructorId", false] },
                { $toString: "$tenantInstructorId" },
                "platform",
              ],
            },
          },
        },
      ]
    );
    await usersCol.createIndex(
      { email: 1, tenantScope: 1 },
      { unique: true, name: "email_1_tenantScope_1" }
    );
  } catch (err) {
    console.warn("User index migration check skipped:", (err as Error).message);
  }
};