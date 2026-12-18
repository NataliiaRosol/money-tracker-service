/*
  Warnings:

  - The values [OWNER] on the enum `AccountRole` will be removed. If these variants are still used in the database, this will fail.

*/
-- AlterEnum
BEGIN;
CREATE TYPE "AccountRole_new" AS ENUM ('EDITOR', 'VIEWER');
ALTER TABLE "AccountMember" ALTER COLUMN "role" TYPE "AccountRole_new" USING ("role"::text::"AccountRole_new");
ALTER TABLE "AccountInvitation" ALTER COLUMN "role" TYPE "AccountRole_new" USING ("role"::text::"AccountRole_new");
ALTER TYPE "AccountRole" RENAME TO "AccountRole_old";
ALTER TYPE "AccountRole_new" RENAME TO "AccountRole";
DROP TYPE "public"."AccountRole_old";
COMMIT;
