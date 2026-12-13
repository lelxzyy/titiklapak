import { PrismaClient } from "@prisma/client";
import { seedDatabase } from "../src/lib/seed-data";

const prisma = new PrismaClient();

async function main() {
  console.log("Seeding Smart Sunmor UGM MongoDB database...");
  await seedDatabase(prisma, { reset: true });
  console.log("Seeded 12 stands, 4 zones, 6 categories, 1 boundary, and demo users.");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
