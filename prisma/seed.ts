import { PrismaClient } from "@prisma/client";
import { seedDatabase } from "../src/lib/seed-data";

const prisma = new PrismaClient();

async function main() {
  console.log("Seeding TitikLapak Jogja (6 Sunmor & CFD locations) MongoDB database...");
  await seedDatabase(prisma, { reset: true });
  console.log("Seeded 6 locations, 15 road-aligned zones, 66 stands, 6 categories, and demo users.");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
