import { Pool } from "pg";

const g = globalThis as unknown as { __mtPool?: Pool };

export function getPool(): Pool {
  if (!g.__mtPool) {
    const url = process.env.DATABASE_URL;
    if (!url) throw new Error("DATABASE_URL 환경변수가 없습니다");
    const local = /@(localhost|127\.0\.0\.1)(:|\/)/.test(url);
    g.__mtPool = new Pool({
      connectionString: url,
      max: Number(process.env.PG_POOL_MAX || 5),
      idleTimeoutMillis: 10_000,
      connectionTimeoutMillis: 8_000,
      ssl: local ? undefined : { rejectUnauthorized: false },
    });
    g.__mtPool.on("error", () => {});
  }
  return g.__mtPool;
}

export async function q<T = Record<string, unknown>>(text: string, params: unknown[] = []): Promise<T[]> {
  const r = await getPool().query(text, params);
  return r.rows as T[];
}
