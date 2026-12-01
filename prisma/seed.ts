import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";

async function seedDevelopmentData() {
  if (process.env.NODE_ENV !== "development") {
    throw new Error("Development seed is blocked unless NODE_ENV=development.");
  }

  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error("DATABASE_URL is required to seed development data.");
  }

  const databaseUrl = new URL(connectionString);
  const databaseName = decodeURIComponent(databaseUrl.pathname.slice(1)).toLowerCase();
  if (!["localhost", "127.0.0.1"].includes(databaseUrl.hostname)) {
    throw new Error("Development seed is limited to a local PostgreSQL database.");
  }
  if (/(^|[_-])(prod|production)([_-]|$)/.test(databaseName)) {
    throw new Error("Development seed is blocked for production-named databases.");
  }

  const prisma = new PrismaClient({
    adapter: new PrismaPg({ connectionString }),
  });

  try {
    await prisma.clinicSettings.upsert({
      where: { id: "clinic" },
      update: {},
      create: {
        id: "clinic",
        timezone: "Asia/Kathmandu",
        defaultAppointmentDurationMinutes: 30,
        bookingEnabled: false,
      },
    });

    for (let dayOfWeek = 0; dayOfWeek <= 6; dayOfWeek += 1) {
      await prisma.workingHours.upsert({
        where: { dayOfWeek },
        update: {},
        create: { dayOfWeek, isOpen: false },
      });
    }

    await prisma.service.upsert({
      where: { id: "dev-sample-service" },
      update: {},
      create: {
        id: "dev-sample-service",
        name: "Development sample service",
        description: "Development-only sample. This is not an approved clinic service.",
        isActive: false,
        displayOrder: 0,
      },
    });
  } finally {
    await prisma.$disconnect();
  }
}

await seedDevelopmentData();
