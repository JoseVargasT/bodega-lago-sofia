/* Configuración de Supabase.
   Copia estos dos valores desde Supabase → Project Settings → API.
   La "anon public key" es pública por diseño: la seguridad la dan las reglas de schema.sql. */
window.BODEGA_CONFIG = {
  SUPABASE_URL: 'https://TU_PROYECTO.supabase.co',
  SUPABASE_ANON_KEY: 'TU_ANON_KEY'
};
