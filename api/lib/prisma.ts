import "dotenv/config";
import { PrismaClient } from "@prisma/client";
import { PrismaBetterSqlite3 } from "@prisma/adapter-better-sqlite3";
import path from "path";

const globalForPrisma = global as unknown as { prisma: PrismaClient };

console.log("DATABASE_URL:", process.env.DATABASE_URL);
// Handle DATABASE_URL to get file path
const dbUrl = process.env.DATABASE_URL || "file:./dev.db";
console.log("dbUrl:", dbUrl);

// Prisma 7 adapter expects { url: string }
const adapter = new PrismaBetterSqlite3({ url: dbUrl });

export const prisma =
  globalForPrisma.prisma ||
  new PrismaClient({
    adapter,
    log: process.env.NODE_ENV === "test" ? [] : ["query"],
  });

if (process.env.NODE_ENV !== "production") globalForPrisma.prisma = prisma;

