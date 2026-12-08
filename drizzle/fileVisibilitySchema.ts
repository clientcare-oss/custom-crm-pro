/**
 * Dedicated Schema Module for Client File Visibility Controls (Phase 00.5)
 *
 * Kept separate from `drizzle/schema.ts` to preserve existing SHA-256 schema integrity safeguards
 * while enforcing server-side client/staff document visibility boundaries in D1 and local SQLite.
 */
import { sqliteTable, text, integer } from "drizzle-orm/sqlite-core";

export const clientFileVisibility = sqliteTable("client_file_visibility", {
  fileKey: text("file_key").primaryKey(),
  fileId: integer("file_id"),
  studentContactId: integer("student_contact_id"),
  visibleToClient: integer("visible_to_client").notNull().default(1),
  classification: text("classification").notNull().default("shared"),
  updatedByUserId: integer("updated_by_user_id"),
  updatedAt: text("updated_at").notNull(),
});

export type ClientFileVisibilityRow = typeof clientFileVisibility.$inferSelect;
export type InsertClientFileVisibilityRow = typeof clientFileVisibility.$inferInsert;
