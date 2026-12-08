import { queryCloudflareD1, getLocalDbClient } from "../_core/d1Client";

export interface StudentPhotoRecord {
  studentContactId: number;
  photoKey: string;
  photoUrl: string;
  mimeType: string;
  uploadedByRole: "parent" | "advocate";
  uploadedByName: string | null;
  updatedAt: Date;
}

const CREATE_STUDENT_PHOTOS_DDL = `
  CREATE TABLE IF NOT EXISTS student_photos (
    student_contact_id INTEGER PRIMARY KEY,
    photo_key TEXT NOT NULL,
    photo_url TEXT NOT NULL,
    mime_type TEXT NOT NULL,
    uploaded_by_role TEXT DEFAULT 'advocate',
    uploaded_by_name TEXT,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP NOT NULL
  )
`;

const inMemoryStudentPhotos = new Map<number, StudentPhotoRecord>();
let d1TableEnsured = false;

/** Clears in-memory photo cache for isolated unit tests. */
export function clearInMemoryStudentPhotosForTest(): void {
  inMemoryStudentPhotos.clear();
}

function isVitestRuntime(): boolean {
  return process.env.NODE_ENV === "test" || Boolean(process.env.VITEST);
}

function formatPhotoRow(row: Record<string, unknown>): StudentPhotoRecord {
  const roleRaw = String(row.uploaded_by_role ?? row.uploadedByRole ?? "advocate");
  return {
    studentContactId: Number(row.student_contact_id ?? row.studentContactId),
    photoKey: String(row.photo_key ?? row.photoKey ?? ""),
    photoUrl: String(row.photo_url ?? row.photoUrl ?? ""),
    mimeType: String(row.mime_type ?? row.mimeType ?? "image/jpeg"),
    uploadedByRole: roleRaw === "parent" ? "parent" : "advocate",
    uploadedByName: (row.uploaded_by_name ?? row.uploadedByName ?? null) as string | null,
    updatedAt:
      row.updated_at || row.updatedAt
        ? new Date(String(row.updated_at ?? row.updatedAt))
        : new Date(),
  };
}

async function ensureStudentPhotosTable(): Promise<void> {
  if (isVitestRuntime()) return;

  try {
    const cfDb = (globalThis as Record<string, any>).__CF_ENV_DB__;
    if (cfDb) {
      await cfDb.prepare(CREATE_STUDENT_PHOTOS_DDL).run();
    }
  } catch {}

  if (!d1TableEnsured) {
    try {
      await queryCloudflareD1(CREATE_STUDENT_PHOTOS_DDL, []);
      d1TableEnsured = true;
    } catch {}
  }

  try {
    const local = getLocalDbClient();
    await local.execute(CREATE_STUDENT_PHOTOS_DDL);
  } catch {}
}

/** Fetches the stored photo metadata for a student contact, or null if none exists. */
export async function getStudentPhoto(
  studentContactId: number
): Promise<StudentPhotoRecord | null> {
  if (!isVitestRuntime()) {
    await ensureStudentPhotosTable();

    const cfDb = (globalThis as Record<string, any>).__CF_ENV_DB__;
    if (cfDb) {
      try {
        const row = await cfDb
          .prepare("SELECT * FROM student_photos WHERE student_contact_id = ? LIMIT 1")
          .bind(studentContactId)
          .first();
        if (row) {
          const rec = formatPhotoRow(row as Record<string, unknown>);
          inMemoryStudentPhotos.set(studentContactId, rec);
          return rec;
        }
      } catch {}
    }

    try {
      const rows = await queryCloudflareD1(
        "SELECT * FROM student_photos WHERE student_contact_id = ? LIMIT 1",
        [studentContactId]
      );
      if (rows && rows.length > 0) {
        const rec = formatPhotoRow(rows[0] as Record<string, unknown>);
        inMemoryStudentPhotos.set(studentContactId, rec);
        return rec;
      }
    } catch {}

    try {
      const local = getLocalDbClient();
      const res = await local.execute({
        sql: "SELECT * FROM student_photos WHERE student_contact_id = ? LIMIT 1",
        args: [studentContactId],
      });
      if (res.rows && res.rows.length > 0) {
        const rec = formatPhotoRow(res.rows[0] as Record<string, unknown>);
        inMemoryStudentPhotos.set(studentContactId, rec);
        return rec;
      }
    } catch {}
  }

  return inMemoryStudentPhotos.get(studentContactId) ?? null;
}

/** Fetches photos for multiple student IDs in one batch. */
export async function getStudentPhotosByIds(
  studentContactIds: number[]
): Promise<Record<number, StudentPhotoRecord>> {
  const uniqueIds = Array.from(
    new Set(studentContactIds.filter((id) => Number.isFinite(id) && id > 0))
  );
  const out: Record<number, StudentPhotoRecord> = {};
  for (const id of uniqueIds) {
    const rec = await getStudentPhoto(id);
    if (rec) out[id] = rec;
  }
  return out;
}

/** Saves or replaces a student's uploaded portrait across D1, local SQLite, and memory cache. */
export async function upsertStudentPhoto(params: {
  studentContactId: number;
  photoKey: string;
  photoUrl: string;
  mimeType: string;
  uploadedByRole: "parent" | "advocate";
  uploadedByName: string | null;
}): Promise<StudentPhotoRecord> {
  const now = new Date();
  const record: StudentPhotoRecord = {
    studentContactId: params.studentContactId,
    photoKey: params.photoKey,
    photoUrl: params.photoUrl,
    mimeType: params.mimeType,
    uploadedByRole: params.uploadedByRole,
    uploadedByName: params.uploadedByName,
    updatedAt: now,
  };

  inMemoryStudentPhotos.set(params.studentContactId, record);

  if (!isVitestRuntime()) {
    await ensureStudentPhotosTable();
    const sql = `
      INSERT INTO student_photos (
        student_contact_id, photo_key, photo_url, mime_type, uploaded_by_role, uploaded_by_name, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(student_contact_id) DO UPDATE SET
        photo_key = excluded.photo_key,
        photo_url = excluded.photo_url,
        mime_type = excluded.mime_type,
        uploaded_by_role = excluded.uploaded_by_role,
        uploaded_by_name = excluded.uploaded_by_name,
        updated_at = excluded.updated_at
    `;
    const args = [
      record.studentContactId,
      record.photoKey,
      record.photoUrl,
      record.mimeType,
      record.uploadedByRole,
      record.uploadedByName,
      now.toISOString(),
    ];

    const cfDb = (globalThis as Record<string, any>).__CF_ENV_DB__;
    if (cfDb) {
      try {
        await cfDb.prepare(sql).bind(...args).run();
      } catch {}
    }

    try {
      await queryCloudflareD1(sql, args);
    } catch {}

    try {
      const local = getLocalDbClient();
      await local.execute({ sql, args });
    } catch {}
  }

  return record;
}

/** Deletes a student's stored photo record across D1, local SQLite, and memory cache. */
export async function deleteStudentPhoto(studentContactId: number): Promise<void> {
  inMemoryStudentPhotos.delete(studentContactId);

  if (!isVitestRuntime()) {
    await ensureStudentPhotosTable();
    const sql = "DELETE FROM student_photos WHERE student_contact_id = ?";

    const cfDb = (globalThis as Record<string, any>).__CF_ENV_DB__;
    if (cfDb) {
      try {
        await cfDb.prepare(sql).bind(studentContactId).run();
      } catch {}
    }

    try {
      await queryCloudflareD1(sql, [studentContactId]);
    } catch {}

    try {
      const local = getLocalDbClient();
      await local.execute({ sql, args: [studentContactId] });
    } catch {}
  }
}
