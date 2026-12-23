import bcrypt from "bcryptjs";
import { env } from "../config/env.js";
import { connectDB } from "../config/db.js";
import { User } from "../modules/users/user.model.js";
import { Course } from "../modules/courses/course.model.js";
import { Enrollment } from "../modules/enrollments/enrollment.model.js";
import { Payment } from "../modules/payments/payment.model.js";
import { SupportTicket } from "../modules/support/support.model.js";
import { LessonComment } from "../modules/courses/lessonComment.model.js";

const DEMO_COURSES = [
  {
    slug: "full-stack-mern-nextjs-bootcamp-bd",
    title: "Full-Stack MERN & Next.js 16 Career Bootcamp",
    category: "Web Development",
    level: "intermediate" as const,
    price: 4500,
    seatLimit: 60,
    enrolledCount: 24,
    thumbnail:
      "https://placehold.co/800x450/0f172a/6366f1?text=MERN+%26+Next.js+16+Bootcamp",
    description:
      "Master TypeScript, Next.js App Router, Express 5 MVC, MongoDB, JWT security, and local SSLCommerz & EPS payment gateways with real production projects.",
  },
  {
    slug: "hsc-physics-complete-mastery-2026",
    title: "HSC Physics 1st & 2nd Paper Complete Batch 2026",
    category: "HSC Academic",
    level: "beginner" as const,
    price: 2200,
    seatLimit: 100,
    enrolledCount: 68,
    thumbnail:
      "https://placehold.co/800x450/0f172a/06b6d4?text=HSC+Physics+2026+Batch",
    description:
      "Chapter-by-chapter conceptual classes, CQ & MCQ solving, formula sheets, and weekly model tests tailored for Bangladesh HSC students.",
  },
  {
    slug: "buet-du-engineering-admission-math",
    title: "BUET & DU A-Unit Higher Math Admission Intensive",
    category: "Admission",
    level: "advanced" as const,
    price: 3500,
    seatLimit: 50,
    enrolledCount: 41,
    thumbnail:
      "https://placehold.co/800x450/0f172a/818cf8?text=BUET+%26+DU+Admission+Math",
    description:
      "High-speed problem solving, previous 15-year question bank breakdown, and shortcut techniques for top engineering & university admission tests.",
  },
  {
    slug: "spoken-english-presentation-skills-bd",
    title: "Practical Spoken English & Workplace Presentation",
    category: "Language",
    level: "beginner" as const,
    price: 1800,
    seatLimit: 80,
    enrolledCount: 35,
    thumbnail:
      "https://placehold.co/800x450/0f172a/22d3ee?text=Spoken+English+Mastery",
    description:
      "Build real speaking fluency for job interviews, university presentations, and international client meetings with guided practice.",
  },
  {
    slug: "technical-seo-local-growth-bangladesh",
    title: "Technical SEO, E-E-A-T & Organic Growth Mastery",
    category: "Digital Marketing",
    level: "intermediate" as const,
    price: 3200,
    seatLimit: 40,
    enrolledCount: 19,
    thumbnail:
      "https://placehold.co/800x450/0f172a/6366f1?text=Technical+SEO+%26+Growth",
    description:
      "Learn keyword clustering, Core Web Vitals optimization, JSON-LD structured data, and bilingual SEO strategies for Bangladeshi SaaS and e-commerce sites.",
  },
  {
    slug: "ui-ux-design-figma-tailwind-systems",
    title: "Modern UI/UX Design with Figma & Design Systems",
    category: "Design",
    level: "beginner" as const,
    price: 2500,
    seatLimit: 45,
    enrolledCount: 22,
    thumbnail:
      "https://placehold.co/800x450/0f172a/a78bfa?text=UI%2FUX+Figma+Systems",
    description:
      "Design mobile-first dashboards, dark glassmorphism interfaces, and developer-ready component libraries in Figma.",
  },
  {
    slug: "quranic-arabic-grammar-foundations",
    title: "Quranic Arabic & Nahw-Sarf Foundations (Bangla)",
    category: "Madrasa & Islamic Studies",
    level: "beginner" as const,
    price: 1500,
    seatLimit: 120,
    enrolledCount: 54,
    thumbnail:
      "https://placehold.co/800x450/0f172a/10b981?text=Quranic+Arabic+Foundations",
    description:
      "Structured Arabic grammar (Nahw & Sarf) taught in clear Bangla for students and working professionals.",
  },
  {
    slug: "free-intro-to-web-programming-career",
    title: "Free Starter: Web Programming & Career Roadmap",
    category: "Web Development",
    level: "beginner" as const,
    price: 0,
    seatLimit: 500,
    enrolledCount: 112,
    thumbnail:
      "https://placehold.co/800x450/0f172a/38bdf8?text=Free+Web+Dev+Roadmap",
    description:
      "100% free introductory course covering HTML, CSS, JavaScript fundamentals, Git/GitHub workflow, and how to land your first developer role.",
  },
];

async function runSeed() {
  await connectDB(env.MONGO_URI);
  console.log("Connected to MongoDB. Seeding ShikhaiBD demo data...");

  const [adminHash, instructorHash, studentHash] = await Promise.all([
    bcrypt.hash("Admin@1234", 10),
    bcrypt.hash("Instructor@1234", 10),
    bcrypt.hash("Student@1234", 10),
  ]);

  const admin = await User.findOneAndUpdate(
    { email: "admin@shikhaibd.com" },
    {
      $setOnInsert: {
        name: "Md Saifur Rahman (Admin)",
        email: "admin@shikhaibd.com",
        passwordHash: adminHash,
        role: "admin",
        phone: "01711000001",
        isBlocked: false,
        subscriptionPlan: "scale",
        subscriptionStatus: "active",
      },
    },
    { upsert: true, new: true }
  );

  const instructor = await User.findOneAndUpdate(
    { email: "instructor@shikhaibd.com" },
    {
      $setOnInsert: {
        name: "Jahangir Kabir",
        email: "instructor@shikhaibd.com",
        passwordHash: instructorHash,
        role: "instructor",
        phone: "01711000002",
        isBlocked: false,
        academyName: "Jahangir Kabir Academy",
        academySlug: "jahangirkabir",
        subscriptionPlan: "growth",
        subscriptionStatus: "active",
        academyBrand: {
          tagline: "Bangladesh's Premier Online Career & Academic Coaching",
          bio: "Structured courses, live mentorship, and exam-focused batches trusted by thousands of learners across Bangladesh.",
          whatsapp: "+8801711000002",
        },
      },
    },
    { upsert: true, new: true }
  );

  const student = await User.findOneAndUpdate(
    { email: "student@shikhaibd.com" },
    {
      $setOnInsert: {
        name: "Tanvir Ahmed (Student)",
        email: "student@shikhaibd.com",
        passwordHash: studentHash,
        role: "student",
        phone: "01711000003",
        isBlocked: false,
      },
    },
    { upsert: true, new: true }
  );

  const seededCourses = [];
  for (const item of DEMO_COURSES) {
    const course = await Course.findOneAndUpdate(
      { slug: item.slug },
      {
        $setOnInsert: {
          ...item,
          currency: "BDT",
          instructorId: instructor._id,
          academySlug: instructor.academySlug,
          isPublished: true,
          modules: [
            {
              title: "Module 1: Orientation & Fundamentals",
              order: 1,
              lessons: [
                {
                  title: "Course Welcome & Study Plan",
                  videoUrl: "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
                  textContent:
                    "Welcome! Review the weekly schedule, download the starter PDF guide below, and ask any questions in the Q&A discussion box.",
                  attachments: [
                    {
                      title: "Course Syllabus & Roadmap (PDF)",
                      fileUrl: "https://shikhaibd.com/faqs",
                      fileType: "pdf",
                    },
                  ],
                  durationMinutes: 12,
                  isFreePreview: true,
                },
                {
                  title: "Core Concepts Deep Dive",
                  videoUrl: "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
                  textContent:
                    "In this paid lesson we walk through real-world examples and common pitfalls to avoid.",
                  attachments: [],
                  durationMinutes: 25,
                  isFreePreview: false,
                },
              ],
            },
          ],
        },
      },
      { upsert: true, new: true }
    );
    seededCourses.push(course);
  }

  // Seed one Approved enrollment + verified SSLCommerz payment for demo dashboards
  const firstCourse = seededCourses[0];
  if (firstCourse) {
    const demoTranId = "SHK-DEMO-SEED-202601";
    const enrollment = await Enrollment.findOneAndUpdate(
      { studentId: student._id, courseId: firstCourse._id },
      {
        $setOnInsert: {
          studentId: student._id,
          courseId: firstCourse._id,
          instructorId: instructor._id,
          academySlug: instructor.academySlug,
          amount: firstCourse.price,
          currency: "BDT",
          status: "Approved",
          paymentTransactionId: demoTranId,
          approvedAt: new Date(),
        },
      },
      { upsert: true, new: true }
    );

    await Payment.findOneAndUpdate(
      { transactionId: demoTranId },
      {
        $setOnInsert: {
          userId: student._id,
          enrollmentId: enrollment._id,
          courseId: firstCourse._id,
          paymentType: "course_enrollment",
          provider: "sslcommerz",
          transactionId: demoTranId,
          amount: firstCourse.price,
          currency: "BDT",
          status: "completed",
          verified: true,
          paidAt: new Date(),
        },
      },
      { upsert: true, new: true }
    );

    const firstLesson = firstCourse.modules?.[0]?.lessons?.[0] as
      | { _id?: { toString(): string } }
      | undefined;
    if (firstLesson?._id) {
      const existingComment = await LessonComment.findOne({
        courseId: firstCourse._id,
        userId: student._id,
      }).lean();
      if (!existingComment) {
        await LessonComment.create({
          courseId: firstCourse._id,
          lessonId: firstLesson._id.toString(),
          userId: student._id,
          content:
            "Assalamu Alaikum! Very clear roadmap — excited to build the full-stack project.",
        });
      }
    }
  }

  // Seed a sample support ticket
  const existingTicket = await SupportTicket.findOne({
    userId: instructor._id,
    subject: "Custom Domain DNS Verification Request",
  }).lean();
  if (!existingTicket) {
    await SupportTicket.create({
      userId: instructor._id,
      subject: "Custom Domain DNS Verification Request",
      category: "custom_domain",
      message:
        "We pointed our A record to 187.7.22.33 for our academy. Please verify when convenient.",
      status: "Open",
    });
  }

  console.log("Seed completed successfully!");
  console.log("Demo Accounts:");
  console.log(`  Admin:      ${admin.email} / Admin@1234`);
  console.log(`  Instructor: ${instructor.email} / Instructor@1234 (jahangirkabir.shikhaibd.com)`);
  console.log(`  Student:    ${student.email} / Student@1234`);
  process.exit(0);
}

runSeed().catch((err) => {
  console.error("Seed failed:", err);
  process.exit(1);
});
