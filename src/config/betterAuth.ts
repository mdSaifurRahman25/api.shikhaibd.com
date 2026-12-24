import { betterAuth } from "better-auth";
import { mongodbAdapter } from "@better-auth/mongo-adapter";
import { MongoClient } from "mongodb";
import { env } from "./env.js";

/**
 * Better Auth handles Google OAuth identity verification using isolated
 * `better_auth_*` collections so it never conflicts with our Mongoose `users`
 * collection. After Google verification, `/api/v1/auth/better-auth/bridge`
 * issues our standard HttpOnly JWT cookie.
 */
let cachedClient: MongoClient | null = null;

const getMongoClient = (): MongoClient => {
  if (cachedClient) return cachedClient;
  if (!env.MONGO_URI) {
    throw new Error("MONGO_URI is required for Better Auth");
  }
  cachedClient = new MongoClient(env.MONGO_URI, {
    maxPoolSize: 5,
    serverSelectionTimeoutMS: 10000,
  });
  return cachedClient;
};

const createBetterAuthInstance = () => {
  const client = getMongoClient();
  const db = client.db(env.MONGO_DB_NAME);
  const hasGoogle = Boolean(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET);

  return betterAuth({
    secret: env.BETTER_AUTH_SECRET,
    baseURL: env.BETTER_AUTH_URL,
    basePath: "/api/auth",
    // Omit `{ client }` to disable multi-document transactions on standalone MongoDB
    database: mongodbAdapter(db),
    trustedOrigins: [
      ...env.CORS_ORIGINS,
      "https://*.shikhaibd.com",
      ...(!env.IS_PROD ? ["http://*.localhost:3000"] : []),
    ],
    advanced:
      env.IS_PROD && env.COOKIE_DOMAIN
        ? {
            crossSubDomainCookies: {
              enabled: true,
              domain: env.COOKIE_DOMAIN,
            },
          }
        : undefined,
    user: { modelName: "better_auth_user" },
    session: { modelName: "better_auth_session" },
    account: { modelName: "better_auth_account" },
    verification: { modelName: "better_auth_verification" },
    socialProviders: hasGoogle
      ? {
          google: {
            clientId: env.GOOGLE_CLIENT_ID,
            clientSecret: env.GOOGLE_CLIENT_SECRET,
            // Always show Google account picker AND Cancel/Continue consent screen
            prompt: "select_account consent",
          },
        }
      : {},
  });
};

type BetterAuthInstance = ReturnType<typeof createBetterAuthInstance>;
let cachedAuth: BetterAuthInstance | null = null;

export const getBetterAuth = (): BetterAuthInstance => {
  if (cachedAuth) return cachedAuth;
  cachedAuth = createBetterAuthInstance();
  return cachedAuth;
};
