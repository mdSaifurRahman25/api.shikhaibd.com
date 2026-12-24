import bcrypt from "bcryptjs";
import mongoose from "mongoose";
import { env } from "../config/env.js";
import { connectDB } from "../config/db.js";
import { User } from "../modules/users/user.model.js";
import { Course } from "../modules/courses/course.model.js";

interface SeedCourseDef {
  slug: string;
  title: string;
  category: string;
  level: "beginner" | "intermediate" | "advanced";
  price: number;
  seatLimit: number;
  thumbnail: string;
  description: string;
}

const SHIKHAI_BD_ACADEMY_COURSES: SeedCourseDef[] = [
  {
    slug: "software-development-system-design-bd",
    title: "Software Development & System Design",
    category: "Web Development",
    level: "intermediate",
    price: 500,
    seatLimit: 50,
    thumbnail:
      "https://placehold.co/800x450/0f172a/6366f1?text=Software+Development+%26+System+Design",
    description:
      "Hands-on backend architecture, clean TypeScript MVC design, database indexing, and production deployment best practices.",
  },
  {
    slug: "ai-powered-full-stack-web-development",
    title: "AI-Powered Full-Stack Web Development",
    category: "Web Development",
    level: "advanced",
    price: 2500,
    seatLimit: 60,
    thumbnail:
      "https://placehold.co/800x450/0f172a/06b6d4?text=AI+Full-Stack+Web+Development",
    description:
      "Build production Next.js 16, Express 5, MongoDB, and AI-assisted full-stack web apps with local payment gateways.",
  },
  {
    slug: "modern-ui-ux-design-figma-systems",
    title: "Modern UI/UX Design with Figma & Design Systems",
    category: "Design",
    level: "beginner",
    price: 1500,
    seatLimit: 45,
    thumbnail:
      "https://placehold.co/800x450/0f172a/a78bfa?text=Modern+UI%2FUX+Design+with+Figma",
    description:
      "Design mobile-first SaaS dashboards, dark glassmorphism interfaces, and reusable component libraries in Figma.",
  },
  {
    slug: "technical-seo-organic-growth-mastery",
    title: "Technical SEO & Organic Growth Mastery",
    category: "Digital Marketing",
    level: "intermediate",
    price: 2000,
    seatLimit: 40,
    thumbnail:
      "https://placehold.co/800x450/0f172a/22d3ee?text=Technical+SEO+%26+Growth",
    description:
      "Master Core Web Vitals, keyword clustering, E-E-A-T, structured data, and bilingual SEO for Bangladeshi businesses.",
  },
  {
    slug: "free-starter-programming-career-roadmap",
    title: "Free Starter: Programming & Career Roadmap",
    category: "Web Development",
    level: "beginner",
    price: 0,
    seatLimit: 500,
    thumbnail:
      "https://placehold.co/800x450/0f172a/10b981?text=Free+Programming+Roadmap",
    description:
      "100% free starter course covering HTML, CSS, JavaScript, Git/GitHub workflow, and interview preparation.",
  },
];

const JAHANGIR_KABIR_ACADEMY_COURSES: SeedCourseDef[] = [
  {
    slug: "hsc-physics-complete-mastery-2026",
    title: "HSC Physics 1st & 2nd Paper Complete Batch 2026",
    category: "HSC Academic",
    level: "beginner",
    price: 2200,
    seatLimit: 100,
    thumbnail:
      "https://placehold.co/800x450/0f172a/06b6d4?text=HSC+Physics+2026+Batch",
    description:
      "Chapter-by-chapter conceptual classes, CQ & MCQ solving, formula sheets, and weekly model tests for HSC students.",
  },
  {
    slug: "buet-du-engineering-admission-math",
    title: "BUET & DU A-Unit Higher Math Admission Intensive",
    category: "Admission",
    level: "advanced",
    price: 3500,
    seatLimit: 50,
    thumbnail:
      "https://placehold.co/800x450/0f172a/818cf8?text=BUET+%26+DU+Admission+Math",
    description:
      "High-speed problem solving, 15-year question bank analysis, and shortcut techniques for top engineering admissions.",
  },
  {
    slug: "hsc-chemistry-organic-quantitative-mastery",
    title: "HSC Chemistry Organic & Quantitative Mastery",
    category: "HSC Academic",
    level: "intermediate",
    price: 2000,
    seatLimit: 80,
    thumbnail:
      "https://placehold.co/800x450/0f172a/6366f1?text=HSC+Chemistry+Mastery",
    description:
      "Complete reaction mechanism maps, stoichiometry problem sets, and board exam CQ practice for HSC Chemistry.",
  },
  {
    slug: "spoken-english-presentation-skills-bd",
    title: "Practical Spoken English & Workplace Presentation",
    category: "Language",
    level: "beginner",
    price: 1800,
    seatLimit: 80,
    thumbnail:
      "https://placehold.co/800x450/0f172a/22d3ee?text=Spoken+English+Mastery",
    description:
      "Build speaking fluency for interviews, university presentations, and everyday professional communication.",
  },
  {
    slug: "free-hsc-board-exam-strategy-guide",
    title: "Free HSC Board Exam Strategy & Formula Guide",
    category: "HSC Academic",
    level: "beginner",
    price: 0,
    seatLimit: 500,
    thumbnail:
      "https://placehold.co/800x450/0f172a/10b981?text=Free+HSC+Exam+Strategy",
    description:
      "Free orientation batch covering high-yield board topics, time management, and revision checklists.",
  },
];

const buildDefaultModules = (courseTitle: string) => [
  {
    title: "Module 1: Orientation & Core Foundations",
    order: 1,
    lessons: [
      {
        title: `Welcome to ${courseTitle}`,
        videoUrl: "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
        durationMinutes: 12,
        isFreePreview: true,
        textContent:
          "Course roadmap, study schedule, and how to get the best results from every module.",
      },
      {
        title: "Core Concepts & Practical Setup",
        videoUrl: "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
        durationMinutes: 28,
        isFreePreview: false,
      },
    ],
  },
  {
    title: "Module 2: Practice Problems & Assessment",
    order: 2,
    lessons: [
      {
        title: "Guided Walkthrough & Real Examples",
        videoUrl: "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
        durationMinutes: 35,
        isFreePreview: false,
      },
    ],
  },
];

async function runResetAndSeed() {
  await connectDB(env.MONGO_URI);
  const db = mongoose.connection.db;
  if (!db) {
    throw new Error("Database connection is not initialized");
  }

  console.log(`Connected to DB "${db.databaseName}". Wiping all collections...`);

  const collections = await db.listCollections().toArray();
  for (const col of collections) {
    if (col.name.startsWith("system.")) continue;
    const res = await db.collection(col.name).deleteMany({});
    console.log(`  Cleared ${col.name}: ${res.deletedCount} documents removed`);
  }

  const [adminHash, academy1Hash, academy2Hash] = await Promise.all([
    bcrypt.hash("Admin@1234", 10),
    bcrypt.hash("Academy@1234", 10),
    bcrypt.hash("Instructor@1234", 10),
  ]);

  const admin = await User.create({
    name: "Md Saifur Rahman (Admin)",
    email: "admin@shikhaibd.com",
    isEmailVerified: true,
    passwordHash: adminHash,
    authProvider: "email",
    role: "admin",
    tenantScope: "platform",
    phone: "01711000001",
    isBlocked: false,
    subscriptionPlan: "scale",
    subscriptionStatus: "active",
  });

  const academy1 = await User.create({
    name: "Shikhai BD",
    email: "academy1@shikhaibd.com",
    isEmailVerified: true,
    passwordHash: academy1Hash,
    authProvider: "email",
    role: "instructor",
    tenantScope: "platform",
    phone: "01711000002",
    isBlocked: false,
    academyName: "Shikhai BD Academy",
    academySlug: "shikhai-bd-academy",
    subscriptionPlan: "growth",
    subscriptionStatus: "active",
    academyBrand: {
      tagline: "Empowering Tech & Career Learners Across Bangladesh",
      bio: "Project-based software development, UI/UX design, and digital growth courses built for Bangladeshi learners.",
      whatsapp: "+8801711000002",
    },
  });

  const academy2 = await User.create({
    name: "Jahangir Kabir",
    email: "instructor@shikhaibd.com",
    isEmailVerified: true,
    passwordHash: academy2Hash,
    authProvider: "email",
    role: "instructor",
    tenantScope: "platform",
    phone: "01711000003",
    isBlocked: false,
    academyName: "Jahangir Kabir Academy",
    academySlug: "jahangirkabir",
    subscriptionPlan: "growth",
    subscriptionStatus: "active",
    academyBrand: {
      tagline: "Bangladesh's Premier HSC & University Admission Academy",
      bio: "Structured HSC science batches, BUET/DU admission intensives, and spoken English programs.",
      whatsapp: "+8801711000003",
    },
  });

  await Course.insertMany([
    ...SHIKHAI_BD_ACADEMY_COURSES.map((c) => ({
      ...c,
      currency: "BDT" as const,
      enrolledCount: 0,
      instructorId: academy1._id,
      academySlug: academy1.academySlug,
      isPublished: true,
      modules: buildDefaultModules(c.title),
    })),
    ...JAHANGIR_KABIR_ACADEMY_COURSES.map((c) => ({
      ...c,
      currency: "BDT" as const,
      enrolledCount: 0,
      instructorId: academy2._id,
      academySlug: academy2.academySlug,
      isPublished: true,
      modules: buildDefaultModules(c.title),
    })),
  ]);

  console.log("\nReset & Seed Complete (0 students, 0 enrollments, 0 payments, 0 payouts):");
  console.log(`  Super Admin : ${admin.email} / Admin@1234`);
  console.log(
    `  Academy #1  : ${academy1.academyName} (https://${academy1.academySlug}.shikhaibd.com) — ${academy1.email} / Academy@1234 (5 courses)`
  );
  console.log(
    `  Academy #2  : ${academy2.academyName} (https://${academy2.academySlug}.shikhaibd.com) — ${academy2.email} / Instructor@1234 (5 courses)`
  );

  await mongoose.disconnect();
  process.exit(0);
}

runResetAndSeed().catch((err) => {
  console.error("Reset & Seed failed:", err);
  process.exit(1);
});
