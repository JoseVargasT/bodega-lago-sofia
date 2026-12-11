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

  /* ---------------- Acceso del personal: correo + contraseña ---------------- */
  // El enlace de "restablecer contraseña" vuelve a la app con este evento
  let recuperando = /type=recovery/.test(location.hash);
  if (sb) sb.auth.onAuthStateChange(ev => { if (ev === 'PASSWORD_RECOVERY') { recuperando = true; abrir('nueva'); } });

  const urlApp = () => location.origin + location.pathname;
  let caja = null;
  function estilos() {
    if (document.getElementById('accStyle')) return;
    const st = document.createElement('style'); st.id = 'accStyle';
    st.textContent = `#acc{position:fixed;inset:0;z-index:90;display:grid;place-items:center;padding:16px;background:rgb(2 10 14/.7);backdrop-filter:blur(6px)}
#acc .box{width:min(400px,100%);background:#0a2731;border:1px solid var(--line,#1f4d55);border-radius:18px;padding:22px;box-shadow:0 20px 60px rgb(0 0 0/.5);color:var(--ink,#e6fbfa)}
#acc h2{margin:0 0 4px;font:700 20px "Space Grotesk",sans-serif}#acc p{margin:0 0 14px;color:var(--mute,#8ab3b6);font-size:14px}
#acc label{display:block;font-size:13px;font-weight:600;color:var(--mute,#8ab3b6);margin:10px 0 4px}
#acc input{width:100%;padding:11px 12px;border-radius:11px;border:1px solid var(--line,#1f4d55);background:#04161d;color:inherit;font:inherit}
#acc .row{display:flex;gap:8px;margin-top:16px}#acc .row button{flex:1}
#acc .b{padding:11px;border-radius:12px;border:0;font-weight:700;cursor:pointer;background:linear-gradient(135deg,#2ee6d6,#13a7b8);color:#04141b}
#acc .s{background:transparent;border:1px solid var(--line,#1f4d55);color:inherit}
#acc .lk{background:none;border:0;color:#2ee6d6;cursor:pointer;padding:0;font:inherit;font-size:13px;text-decoration:underline}
#acc .links{display:flex;justify-content:space-between;gap:8px;margin-top:14px;flex-wrap:wrap}
#acc .msg{margin-top:12px;font-size:13px;min-height:18px}#acc .msg.err{color:#ff7a59}#acc .msg.ok{color:#5cf2a6}`;
    document.head.appendChild(st);
  }
  const cerrarAcc = () => { if (caja) { caja.remove(); caja = null; } };
  const correoOk = m => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(m);
  async function esPersonal(m) {
    const { data } = await sb.from('staff').select('email').eq('email', m).maybeSingle();
    return !!data;
  }
  function abrir(modo, mailPre) {
    estilos(); cerrarAcc();
    const mail = String(mailPre || lsGet('bod_mail') || '').replace(/["<>&']/g, '');
    const vistas = {
      entrar: `<h2>Acceso personal</h2><p>Bodega, Adquisiciones y Gerencia.</p>
        <label for="aMail">Correo</label><input id="aMail" type="email" autocomplete="username" value="${mail}">
        <label for="aPass">Contraseña</label><input id="aPass" type="password" autocomplete="current-password">
        <div class="row"><button class="b s" data-x>Cancelar</button><button class="b" data-go>Ingresar</button></div>
        <div class="links"><button class="lk" data-m="crear">Primera vez: crear contraseña</button><button class="lk" data-m="olvido">¿Olvidaste tu contraseña?</button></div>`,
      crear: `<h2>Crear contraseña</h2><p>Solo la primera vez. Te llegará un correo para confirmar que es tuyo; después entras siempre con tu contraseña.</p>
        <label for="aMail">Correo de Lago Sofía</label><input id="aMail" type="email" autocomplete="username" value="${mail}">
        <label for="aPass">Nueva contraseña (mínimo 8 caracteres)</label><input id="aPass" type="password" autocomplete="new-password">
        <label for="aPass2">Repite la contraseña</label><input id="aPass2" type="password" autocomplete="new-password">
        <div class="row"><button class="b s" data-m="entrar">Volver</button><button class="b" data-go>Crear</button></div>`,
      olvido: `<h2>Restablecer contraseña</h2><p>Te enviaremos un enlace a tu correo para crear una contraseña nueva.</p>
        <label for="aMail">Correo</label><input id="aMail" type="email" autocomplete="username" value="${mail}">
        <div class="row"><button class="b s" data-m="entrar">Volver</button><button class="b" data-go>Enviar enlace</button></div>`,
      nueva: `<h2>Nueva contraseña</h2><p>Escribe tu nueva contraseña.</p>
        <label for="aPass">Nueva contraseña (mínimo 8 caracteres)</label><input id="aPass" type="password" autocomplete="new-password">
        <label for="aPass2">Repite la contraseña</label><input id="aPass2" type="password" autocomplete="new-password">
        <div class="row"><button class="b" data-go>Guardar contraseña</button></div>`
    };
    caja = document.createElement('div'); caja.id = 'acc';
    caja.innerHTML = `<div class="box" role="dialog" aria-modal="true">${vistas[modo]}<div class="msg" id="aMsg"></div></div>`;
    document.body.appendChild(caja);
    const $a = id => caja.querySelector('#' + id);
    const msg = (t, ok) => { const m = $a('aMsg'); m.textContent = t; m.className = 'msg ' + (ok ? 'ok' : 'err'); };
    (caja.querySelector('input') || {}).focus?.();
    caja.addEventListener('keydown', e => { if (e.key === 'Enter') caja.querySelector('[data-go]').click(); if (e.key === 'Escape' && modo !== 'nueva') cerrarAcc(); });
    caja.addEventListener('click', async e => {
      const t = e.target;
      if (t.matches('[data-x]') || (t === caja && modo !== 'nueva')) return cerrarAcc();
      if (t.dataset.m) return abrir(t.dataset.m, $a('aMail')?.value.trim());
      if (!t.matches('[data-go]')) return;
      const m = ($a('aMail')?.value || '').trim().toLowerCase(), p1 = $a('aPass')?.value || '', p2 = $a('aPass2')?.value;
      if (modo !== 'nueva' && !correoOk(m)) return msg('Escribe un correo válido');
      if ((modo === 'crear' || modo === 'nueva') && p1.length < 8) return msg('La contraseña debe tener al menos 8 caracteres');
      if ((modo === 'crear' || modo === 'nueva') && p1 !== p2) return msg('Las contraseñas no coinciden');
      if (modo === 'entrar' && !p1) return msg('Escribe tu contraseña');
      t.disabled = true; msg('Un momento…', true);
      try {
        if (modo !== 'nueva') lsSet('bod_mail', m);
        if (modo === 'entrar') {
          const { error } = await sb.auth.signInWithPassword({ email: m, password: p1 });
          if (error) throw /confirm/i.test(error.message) ? new Error('Aún no confirmas tu correo. Abre el enlace que te enviamos al crear la contraseña.') : new Error('Correo o contraseña incorrectos');
          location.reload(); return;
        }
        if (modo === 'crear') {
          if (!(await esPersonal(m))) throw new Error('Este correo no está registrado como personal de bodega');
          const { data, error } = await sb.auth.signUp({ email: m, password: p1, options: { emailRedirectTo: urlApp() } });
          if (error) throw new Error(/registered|exists/i.test(error.message) ? 'Este correo ya tiene contraseña. Usa "¿Olvidaste tu contraseña?"' : error.message);
          if (data.session) { location.reload(); return; }
          if (data.user && Array.isArray(data.user.identities) && !data.user.identities.length) throw new Error('Este correo ya tiene contraseña. Usa "¿Olvidaste tu contraseña?"');
          msg('Listo. Revisa tu correo y abre el enlace de confirmación; luego ingresa con tu contraseña.', true); return;
        }
        if (modo === 'olvido') {
          const { error } = await sb.auth.resetPasswordForEmail(m, { redirectTo: urlApp() });
          if (error) throw new Error(/rate|seconds/i.test(error.message) ? 'Espera un momento antes de pedir otro enlace' : error.message);
          msg('Te enviamos un enlace. Ábrelo en este dispositivo para crear tu nueva contraseña.', true); return;
        }
        if (modo === 'nueva') {
          const { error } = await sb.auth.updateUser({ password: p1 });
          if (error) throw new Error(/different/i.test(error.message) ? 'La nueva contraseña debe ser distinta a la anterior' : error.message);
          recuperando = false; history.replaceState(null, '', urlApp());
          msg('Contraseña guardada. Entrando…', true); setTimeout(() => location.reload(), 900); return;
        }
      } catch (er) { msg(er.message || 'No se pudo completar. Intenta de nuevo.'); }
      finally { t.disabled = false; }
    });
  }

  function ui() {
    const head = document.querySelector('header'); if (!head || !sb) return;
    const b = document.createElement('button');
    b.className = 'pill'; b.style.cssText = 'background:transparent;border-color:var(--line);color:var(--mute)';
    head.appendChild(b);
    preparar().then(() => {
      if (recuperando) abrir('nueva');
      if (sesion) {
        b.textContent = 'Salir'; b.title = sesion.user.email;
        b.onclick = async () => { await sb.auth.signOut(); location.reload(); };
        if (!staffNombre) setTimeout(() => window.toast && toast('Tu correo no está registrado como personal de bodega'), 800);
      } else {
        b.textContent = 'Acceso personal';
        b.onclick = () => abrir('entrar');
      }
    });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', ui); else ui();
})();
