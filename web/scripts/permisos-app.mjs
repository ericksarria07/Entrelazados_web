// ==========================================================================
// PERMISOS DEL USUARIO DE LA PÁGINA (lo usa scripts/migrar-en-build.mjs)
//
// En producción la página se conecta con DATABASE_URL_APP, el rol `app_web`: puede leer, agregar,
// cambiar y borrar FILAS, y nada más. No puede crear, cambiar, vaciar ni borrar tablas, ni ver el
// esquema `drizzle`. Las migraciones siguen con el dueño (DATABASE_URL_UNPOOLED).
//
// Se corre en cada build de producción, después de migrar, así las tablas nuevas quedan con
// permiso. Se puede repetir sin problema.
// ==========================================================================
export const ROL_APP = "app_web";

const identificador = (nombre) => {
  if (!/^[a-z_][a-z0-9_]{0,62}$/.test(nombre)) throw new Error("nombre de rol no válido");
  return `"${nombre}"`;
};

export const existeRol = async (c, rol = ROL_APP) => (await c.query("SELECT 1 FROM pg_roles WHERE rolname = $1", [rol])).rowCount > 0;

// c: conexión del dueño de las tablas. Todo en una transacción: nunca queda a medias
export async function darPermisos(c, rol = ROL_APP) {
  const r = identificador(rol);
  await c.query("BEGIN");
  try {
    await c.query("SET LOCAL lock_timeout = '30s'");
    await c.query(`REVOKE CREATE ON SCHEMA public FROM PUBLIC, ${r}`);
    await c.query(`GRANT USAGE ON SCHEMA public TO ${r}`);
    await c.query(`REVOKE TRUNCATE, REFERENCES, TRIGGER ON ALL TABLES IN SCHEMA public FROM ${r}`);
    await c.query(`GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO ${r}`);
    await c.query(`GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO ${r}`);
    await c.query("COMMIT");
  } catch (err) {
    await c.query("ROLLBACK").catch(() => {});
    throw err;
  }
}

// c: conexión de la PÁGINA. Devuelve lo que está mal (lista vacía si todo bien): permisos que
// faltan, con los que la página fallaría, y permisos de más, con los que no serviría de nada.
export async function revisarPermisos(c) {
  // El CASE importa: sin él, Postgres puede preguntar por la secuencia antes de mirar si lo es, y falla
  const { rows: [r] } = await c.query(`
    SELECT current_user::text AS rol,
      (SELECT rolsuper OR rolcreaterole OR rolcreatedb OR rolbypassrls FROM pg_roles WHERE rolname = current_user) AS especial,
      EXISTS (SELECT 1 FROM pg_roles WHERE rolname IN ('neon_superuser', 'pg_write_all_data') AND pg_has_role(current_user, oid, 'MEMBER')) AS administrador,
      has_schema_privilege(current_user, 'public', 'CREATE') AS crea,
      (SELECT count(*)::int FROM pg_class t WHERE t.relnamespace = 'public'::regnamespace AND t.relkind IN ('r', 'p')) AS tablas,
      (SELECT count(*)::int FROM pg_class t WHERE t.relnamespace = 'public'::regnamespace AND t.relkind IN ('r', 'p')
         AND NOT (has_table_privilege(t.oid, 'SELECT') AND has_table_privilege(t.oid, 'INSERT') AND has_table_privilege(t.oid, 'UPDATE') AND has_table_privilege(t.oid, 'DELETE'))) AS sin_permiso,
      (SELECT count(*)::int FROM pg_class t WHERE t.relnamespace = 'public'::regnamespace AND t.relkind IN ('r', 'p')
         AND (pg_has_role(current_user, t.relowner, 'MEMBER') OR has_table_privilege(t.oid, 'TRUNCATE'))) AS de_mas,
      (SELECT count(*)::int FROM pg_class s WHERE s.relnamespace = 'public'::regnamespace AND CASE WHEN s.relkind = 'S' THEN NOT has_sequence_privilege(s.oid, 'USAGE') ELSE false END) AS secuencias`);
  const mal = [];
  if (!r.tablas) mal.push("la base no tiene tablas");
  if (r.sin_permiso) mal.push(`${r.sin_permiso} tablas sin permiso`);
  if (r.secuencias) mal.push(`${r.secuencias} secuencias sin permiso`);
  if (r.especial || r.administrador) mal.push(`el rol ${r.rol} es de administración`);
  if (r.crea) mal.push(`el rol ${r.rol} puede crear tablas`);
  if (r.de_mas) mal.push(`el rol ${r.rol} puede vaciar o cambiar ${r.de_mas} tablas`);
  return mal;
}
