import { PGlite } from '@electric-sql/pglite'
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'

const MIGRATIONS = join(import.meta.dirname, '../../supabase/migrations')

// Supabase가 제공하는 것들의 최소 스텁
const SUPABASE_STUB = `
create schema extensions;
create extension if not exists pgcrypto with schema extensions;
create schema auth;
create table auth.users (id uuid primary key);
create function auth.uid() returns uuid language sql stable as $$
  select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
$$;
create role anon nologin;
create role authenticated nologin;
grant usage on schema public, auth, extensions to anon, authenticated;
grant execute on function auth.uid() to anon, authenticated;
alter default privileges in schema public grant all on tables to anon, authenticated;
alter default privileges in schema public grant execute on functions to anon, authenticated;
`

export interface TestDb {
  db: PGlite
  /** 해당 사용자(null = anon)로 쿼리를 실행 */
  asUser<T>(uid: string | null, fn: (q: PGlite['query']) => Promise<T>): Promise<T>
  newUser(): Promise<string>
}

export async function createTestDb(): Promise<TestDb> {
  const db = new PGlite({ extensions: { pgcrypto: (await import('@electric-sql/pglite/contrib/pgcrypto')).pgcrypto } })
  await db.exec(SUPABASE_STUB)
  for (const f of readdirSync(MIGRATIONS).filter((f) => f.endsWith('.sql')).sort()) {
    await db.exec(readFileSync(join(MIGRATIONS, f), 'utf8'))
  }
  return {
    db,
    async asUser(uid, fn) {
      await db.exec(`set role ${uid ? 'authenticated' : 'anon'}`)
      await db.query(`select set_config('request.jwt.claim.sub', $1, false)`, [uid ?? ''])
      try {
        return await fn(db.query.bind(db))
      } finally {
        await db.exec('reset role')
        await db.query(`select set_config('request.jwt.claim.sub', '', false)`)
      }
    },
    async newUser() {
      const r = await db.query<{ id: string }>('insert into auth.users values (gen_random_uuid()) returning id')
      return r.rows[0].id
    },
  }
}
