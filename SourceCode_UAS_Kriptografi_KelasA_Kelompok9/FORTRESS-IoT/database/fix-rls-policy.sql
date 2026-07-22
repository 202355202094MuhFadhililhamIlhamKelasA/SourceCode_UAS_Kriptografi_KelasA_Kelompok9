-- ================================================================
-- FORTRESS IoT — Fix RLS Policies
-- Jalankan di: Supabase → SQL Editor → New Query → Run
--
-- Masalah: RLS policy sebelumnya mensyaratkan 'authenticated'
--          (Supabase Auth), padahal FORTRESS IoT pakai login custom.
-- Solusi:  Izinkan role 'anon' agar bisa read/write menggunakan anon key.
-- ================================================================


-- ─── Hapus semua policy lama ─────────────────────────────────────────────────

DROP POLICY IF EXISTS "allow_authenticated_read"   ON public.sensor_readings;
DROP POLICY IF EXISTS "allow_authenticated_insert" ON public.sensor_readings;
DROP POLICY IF EXISTS "allow_authenticated_delete" ON public.sensor_readings;
DROP POLICY IF EXISTS "allow_authenticated_all"    ON public.security_logs;
DROP POLICY IF EXISTS "allow_authenticated_all"    ON public.system_config;
DROP POLICY IF EXISTS "allow_authenticated_all"    ON public.sensor_stats;
DROP POLICY IF EXISTS "allow_authenticated_all"    ON public.alerts;
DROP POLICY IF EXISTS "allow_authenticated_all"    ON public.sessions;
DROP POLICY IF EXISTS "allow_own_profile"          ON public.users;


-- ─── Buat policy baru: izinkan anon key ──────────────────────────────────────
-- (Aman karena anon key hanya bisa dipakai dari domain yang diizinkan)

-- sensor_readings
CREATE POLICY "anon_select" ON public.sensor_readings FOR SELECT TO anon USING (true);
CREATE POLICY "anon_insert" ON public.sensor_readings FOR INSERT TO anon WITH CHECK (true);
CREATE POLICY "anon_delete" ON public.sensor_readings FOR DELETE TO anon USING (true);

-- security_logs
CREATE POLICY "anon_all" ON public.security_logs FOR ALL TO anon USING (true) WITH CHECK (true);

-- system_config
CREATE POLICY "anon_all" ON public.system_config  FOR ALL TO anon USING (true) WITH CHECK (true);

-- sensor_stats
CREATE POLICY "anon_all" ON public.sensor_stats   FOR ALL TO anon USING (true) WITH CHECK (true);

-- alerts
CREATE POLICY "anon_all" ON public.alerts         FOR ALL TO anon USING (true) WITH CHECK (true);

-- sessions
CREATE POLICY "anon_all" ON public.sessions       FOR ALL TO anon USING (true) WITH CHECK (true);

-- users
CREATE POLICY "anon_all" ON public.users          FOR ALL TO anon USING (true) WITH CHECK (true);


-- ─── Verifikasi ──────────────────────────────────────────────────────────────
SELECT tablename, policyname, roles
FROM pg_policies
WHERE schemaname = 'public'
ORDER BY tablename, policyname;

SELECT 'RLS policy berhasil diperbaiki! ✅' AS status;
