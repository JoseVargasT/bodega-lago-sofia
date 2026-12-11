/* =====================================================================
   Bodega Lago Sofía · Capa de plataforma (Supabase)
   Entrega a la app el mismo "claude.use(...)" que tenía en claude.ai,
   pero guardando todo en Supabase. Así el código de la app no cambia.
   ===================================================================== */
(function () {
  const CFG = window.BODEGA_CONFIG || {};
  const listo = CFG.SUPABASE_URL && CFG.SUPABASE_ANON_KEY && !/TU_/.test(CFG.SUPABASE_URL + CFG.SUPABASE_ANON_KEY);
  const sb = listo && window.supabase ? window.supabase.createClient(CFG.SUPABASE_URL, CFG.SUPABASE_ANON_KEY) : null;

  const nuevoId = () => { const a = 'abcdefghijklmnopqrstuvwxyz0123456789'; let s = ''; const r = crypto.getRandomValues(new Uint8Array(20)); for (const b of r) s += a[b % 36]; return s; };
  const lsGet = k => { try { return localStorage.getItem(k); } catch { return null; } };
  const lsSet = (k, v) => { try { localStorage.setItem(k, v); } catch {} };
  const err = (code, msg) => Object.assign(new Error(msg || code), { code });

  /* ---------------- Base de datos ---------------- */
  function snap(rows) {
    return { docs: rows.map(r => ({ id: r.id, data: () => r.data })), metadata: { fromCache: false } };
  }
  function consulta(col, orden, lim) {
    return {
      orderBy(campo, dir) { return consulta(col, { campo, dir: dir || 'asc' }, lim); },
      limit(n) { return consulta(col, orden, n); },
      onSnapshot(cb, onErr) {
        const mapa = new Map(); let vivo = true;
        const emitir = () => {
          let rows = [...mapa.values()];
          if (orden) { const k = orden.campo, s = orden.dir === 'desc' ? -1 : 1; rows.sort((a, b) => (a.data[k] > b.data[k] ? 1 : a.data[k] < b.data[k] ? -1 : 0) * s); }
          if (lim) rows = rows.slice(0, lim);
          cb(snap(rows));
        };
        const cargar = async () => {
          const todos = []; let desde = 0;
          for (;;) {
            const { data, error } = await sb.from('docs').select('id,data').eq('col', col).range(desde, desde + 999);
            if (error) throw error;
            todos.push(...data); if (data.length < 1000) break; desde += 1000;
          }
          mapa.clear(); for (const r of todos) mapa.set(r.id, r); if (vivo) emitir();
        };
        const canal = sb.channel('docs-' + col + '-' + nuevoId())
          .on('postgres_changes', { event: '*', schema: 'public', table: 'docs', filter: 'col=eq.' + col }, p => {
            if (p.eventType === 'DELETE') mapa.delete(p.old.id); else mapa.set(p.new.id, { id: p.new.id, data: p.new.data });
            emitir();
          })
          .subscribe(st => { if (st === 'SUBSCRIBED') cargar().catch(e => onErr && onErr(e)); else if (st === 'CHANNEL_ERROR' || st === 'TIMED_OUT') onErr && onErr(err('unavailable')); });
        // Al volver a la pestaña, recargar por si se perdieron eventos
        const vis = () => { if (document.visibilityState === 'visible') cargar().catch(() => {}); };
        document.addEventListener('visibilitychange', vis);
        return () => { vivo = false; document.removeEventListener('visibilitychange', vis); sb.removeChannel(canal); };
      }
    };
  }
  function documento(col, id) {
    id = id || nuevoId();
    return {
      id,
      async set(data) {
        const { error } = await sb.from('docs').upsert({ col, id, data }, { onConflict: 'col,id' });
        if (error) throw err(error.code === '42501' ? 'invalid_argument' : 'unavailable', error.message);
      },
      async update(patch) {
        const { error } = await sb.rpc('doc_merge', { p_col: col, p_id: id, p_patch: patch });
        if (error) throw err(/not_found/.test(error.message) ? 'not_found' : 'invalid_argument', error.message);
      },
      async get() {
        const { data, error } = await sb.from('docs').select('data').eq('col', col).eq('id', id).maybeSingle();
        if (error) throw error; return { exists: !!data, data: () => data && data.data };
      },
      async delete() { const { error } = await sb.from('docs').delete().eq('col', col).eq('id', id); if (error) throw error; }
    };
  }
  const db = {
    collection(col) { const q = consulta(col); return Object.assign(q, { doc: id => documento(col, id) }); }
  };

  /* ---------------- Usuario ---------------- */
  let sesion = null, staffNombre = null;
  async function cargarSesion() {
    const { data } = await sb.auth.getSession(); sesion = data.session;
    staffNombre = null;
    if (sesion) {
      const { data: s } = await sb.from('staff').select('nombre').eq('email', (sesion.user.email || '').toLowerCase()).maybeSingle();
      staffNombre = s ? s.nombre : null;
      if (staffNombre) sb.from('perfiles').upsert({ id: sesion.user.id, nombre: staffNombre }).then(() => {});
    }
  }
  const idLocal = () => { let i = lsGet('bod_uid'); if (!i) { i = 'a_' + nuevoId(); lsSet('bod_uid', i); } return i; };
  const user = {
    async id() { return sesion ? sesion.user.id : idLocal(); },
    async me() { return sesion ? { email: sesion.user.email, name: staffNombre || null } : { email: null, name: null }; },
    async profiles(ids) {
      const uu = ids.filter(i => /^[0-9a-f-]{36}$/.test(i)); const out = {};
      if (!uu.length) return out;
      const { data } = await sb.from('perfiles').select('id,nombre').in('id', uu);
      for (const r of data || []) out[r.id] = { name: r.nombre };
      return out;
    }
  };

  /* ---------------- Descargas ---------------- */
  const downloads = {
    async save({ filename, data }) {
      const url = URL.createObjectURL(data instanceof Blob ? data : new Blob([data]));
      const a = document.createElement('a'); a.href = url; a.download = filename; document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 4000); return true;
    }
  };

  /* ---------------- Puerta de entrada ---------------- */
  let preparado = null;
  const preparar = () => preparado || (preparado = sb ? cargarSesion().catch(() => {}) : Promise.resolve());
  window.claude = {
    async use(nombre) {
      if (nombre === 'downloads') return downloads;
      if (!sb) throw err('unavailable', 'Falta configurar Supabase en config.js');
      await preparar();
      if (nombre === 'db') return db;
      if (nombre === 'user') return user;
      return null; // 'mcp': el correo a Adquisiciones lo envía el servidor (función aviso-compra)
    }
  };

  /* ---------------- Botón de acceso del personal ---------------- */
  function ui() {
    const head = document.querySelector('header'); if (!head || !sb) return;
    const b = document.createElement('button');
    b.className = 'pill'; b.style.cssText = 'background:transparent;border-color:var(--line);color:var(--mute)';
    head.appendChild(b);
    preparar().then(() => {
      if (sesion) {
        b.textContent = 'Salir'; b.title = sesion.user.email;
        b.onclick = async () => { await sb.auth.signOut(); location.reload(); };
        if (!staffNombre) setTimeout(() => window.toast && toast('Tu correo no está registrado como personal de bodega'), 800);
      } else {
        b.textContent = 'Acceso personal';
        b.onclick = async () => {
          const mail = (prompt('Correo de Lago Sofía (bodega, adquisiciones o gerencia):') || '').trim().toLowerCase();
          if (!mail) return;
          if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(mail)) return alert('Correo no válido');
          const { error } = await sb.auth.signInWithOtp({ email: mail, options: { emailRedirectTo: location.origin + location.pathname } });
          alert(error ? 'No se pudo enviar el enlace: ' + error.message : 'Te enviamos un enlace a ' + mail + '. Ábrelo en este mismo dispositivo para ingresar.');
        };
      }
    });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', ui); else ui();
})();
