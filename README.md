# Bodega Lago Sofía

App web de bodega: solicitudes de materiales, aprobación con firma y confirmación SAP, compras, inventario con stock crítico y reportes para gerencia.

- **Página:** GitHub Pages (gratis)
- **Datos:** Supabase (gratis para este volumen)
- **Pedir materiales:** cualquiera con el enlace, sin cuenta
- **Aprobar / Compras / Inventario / Reporte:** solo el personal de la tabla `staff`, que entra con un enlace enviado a su correo

---

## 1. Crear la base de datos (Supabase), unos 10 min

1. Entra a <https://supabase.com>, crea una cuenta y luego **New project** (nombre `bodega-lago-sofia`, región *South America (São Paulo)*).
2. Ve a **SQL Editor → New query**, pega todo el contenido de `supabase/schema.sql` y presiona **Run**.
   - Ahí quedan registrados Jose Vargas, Diego Aguila y Marcela Yañez. Para agregar o quitar personas, edita la tabla `staff` en **Table Editor**.
3. Ve a **Project Settings → API** y copia:
   - **Project URL**
   - **anon public key**
4. Abre `config.js` y reemplaza `TU_PROYECTO...` y `TU_ANON_KEY` por esos dos valores.

## 2. Publicar la página (GitHub), unos 5 min

1. En GitHub, crea un repositorio nuevo **público** llamado `bodega-lago-sofia` (Pages gratis requiere repositorio público).
2. Usa **Add file → Upload files** y arrastra *todo el contenido* de esta carpeta, incluidos `.nojekyll` y la carpeta `supabase`. Luego presiona **Commit changes**.
3. Ve a **Settings → Pages**, elige *Deploy from a branch*, rama `main` y carpeta `/ (root)`, y presiona **Save**.
4. En 1 o 2 minutos la app queda en `https://TU_USUARIO.github.io/bodega-lago-sofia/`.

## 3. Habilitar el acceso del personal

En Supabase, ve a **Authentication → URL Configuration**:
- **Site URL:** `https://TU_USUARIO.github.io/bodega-lago-sofia/`
- **Redirect URLs:** agrega esa misma dirección.

En la app, el personal presiona **Acceso personal**, escribe su correo y abre el enlace que le llega. La sesión queda guardada en ese dispositivo.

> Supabase envía pocos correos por hora con su servidor gratuito. Alcanza para 3 personas que ingresan de vez en cuando. Si necesitas más, configura un SMTP propio en **Authentication → Emails → SMTP Settings**.

## 4. (Opcional) Correo automático a Diego por cada solicitud de compra

1. Crea una cuenta en <https://resend.com> y verifica el dominio `lagosofia.cl` (te pedirá agregar registros DNS; pídeselo a TI). Luego crea una **API key**.
2. En Supabase, ve a **Edge Functions → Deploy a new function → Via editor**, nómbrala `aviso-compra`, pega `supabase/functions/aviso-compra/index.ts` y presiona **Deploy**.
3. En **Edge Functions → Secrets**, agrega:
   `RESEND_API_KEY`, `MAIL_FROM` (ej. `Bodega Lago Sofía <bodega@lagosofia.cl>`), `MAIL_TO` (`diego.aguila@lagosofia.cl`) y `APP_URL` (la dirección de GitHub Pages).
4. En **Database → Webhooks → Create**, configura:
   - tabla `docs`
   - evento **Insert**
   - tipo **Supabase Edge Functions**
   - función `aviso-compra`

Sin este paso la app funciona igual: Diego ve las compras en su pestaña y se puede avisar por WhatsApp.

---

## Archivos

| Archivo | Para qué |
|---|---|
| `index.html` | La app completa |
| `plataforma.js` | Conecta la app con Supabase (datos, sesión, descargas) |
| `config.js` | Dirección y clave pública de tu proyecto Supabase |
| `catalogo.json` | Catálogo con stock inicial y stock crítico |
| `reporte-xlsx.js` | Genera los Excel para gerencia |
| `supabase/schema.sql` | Tablas y reglas de acceso |
| `supabase/functions/aviso-compra` | Correo automático a Adquisiciones |

**Cambiar roles o pestañas:** las personas con acceso están en la tabla `staff` de Supabase. Las pestañas que ve cada una se definen en `ROLES` dentro de `index.html`.
**Actualizar el catálogo:** reemplaza `catalogo.json` en el repositorio.

## Notas de seguridad
- La clave *anon* es pública por diseño. Lo que protege los datos son las reglas de `schema.sql`: sin login solo se pueden **crear** pedidos pendientes y solicitudes de compra; aprobar, comprar y ajustar stock exige estar en `staff`.
- Cualquiera que tenga el enlace puede ver el catálogo con su stock y los pedidos. Compártelo solo dentro de la empresa.
- Los proyectos gratuitos de Supabase se pausan tras 7 días sin uso. Con uso diario no pasa.
