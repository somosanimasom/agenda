// Settings: change the account password (server-side scrypt hash)
import { api, clearToken } from './api.js';
import { icons, toast } from './ui.js';

export async function renderSettings(container, refresh, navigate) {
  container.innerHTML = `
    <div class="card card-pad" style="max-width:560px">
      <div class="section-head"><h3>Alterar palavra-passe</h3></div>
      <p class="muted" style="font-size:13.5px;margin-bottom:18px;line-height:1.6">
        A palavra-passe é guardada cifrada no servidor. Ao alterá-la, todas as sessões abertas
        terminam e é necessário iniciar sessão novamente com a nova palavra-passe.
      </p>
      <form id="pw-form" class="form-grid" novalidate style="grid-template-columns:1fr">
        <div class="fld"><label>Palavra-passe atual *</label>
          <input id="pw-cur" type="password" autocomplete="current-password" placeholder="••••••••"></div>
        <div class="fld"><label>Nova palavra-passe *</label>
          <input id="pw-new" type="password" autocomplete="new-password" placeholder="Mínimo 6 caracteres"></div>
        <div class="fld"><label>Confirmar nova palavra-passe *</label>
          <input id="pw-conf" type="password" autocomplete="new-password" placeholder="Repita a nova palavra-passe"></div>
        <div><button class="btn btn-primary" id="pw-save" type="submit">${icons.lock}Guardar nova palavra-passe</button></div>
      </form>
    </div>`;

  container.querySelector('#pw-form').addEventListener('submit', async e => {
    e.preventDefault();
    const cur = container.querySelector('#pw-cur').value;
    const nw = container.querySelector('#pw-new').value;
    const cf = container.querySelector('#pw-conf').value;
    if (!cur) { toast('Indique a palavra-passe atual.', 'err'); container.querySelector('#pw-cur').focus(); return; }
    if (nw.length < 6) { toast('A nova palavra-passe deve ter pelo menos 6 caracteres.', 'err'); container.querySelector('#pw-new').focus(); return; }
    if (nw !== cf) { toast('A confirmação não coincide com a nova palavra-passe.', 'err'); container.querySelector('#pw-conf').focus(); return; }
    const btn = container.querySelector('#pw-save');
    btn.disabled = true;
    try {
      await api('auth.change', { current_password: cur, new_password: nw });
      clearToken();
      toast('Palavra-passe alterada. Inicie sessão com a nova palavra-passe.');
      navigate('/login');
    } catch (ex) { toast(ex.message, 'err'); btn.disabled = false; }
  });
}