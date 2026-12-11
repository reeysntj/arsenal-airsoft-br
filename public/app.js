const grade = document.getElementById('grade-equipamentos');
const abasMarca = document.getElementById('abas-marca');
const abasClasse = document.getElementById('abas-classe');
const campoBusca = document.getElementById('campo-busca');
const filtroOrdem = document.getElementById('filtro-ordem');
const textoContagem = document.getElementById('texto-contagem');

const modal = document.getElementById('modal-ficha');
const modalCorpo = document.getElementById('modal-corpo');
const fecharModal = document.getElementById('fechar-modal');

const barraComparacao = document.getElementById('barra-comparacao');
const compContador = document.getElementById('comp-contador');
const compNomes = document.getElementById('comp-nomes');
const btnLimparComp = document.getElementById('btn-limpar-comp');
const btnAbrirComp = document.getElementById('btn-abrir-comp');
const modalComparacao = document.getElementById('modal-comparacao');
const fecharComparacao = document.getElementById('fechar-comparacao');
const corpoComparacao = document.getElementById('corpo-comparacao');

const btnAbrirCadastro = document.getElementById('btn-abrir-cadastro');
const modalCadastro = document.getElementById('modal-cadastro');
const fecharCadastro = document.getElementById('fechar-cadastro');
const formCadastro = document.getElementById('form-cadastro');
const cadArquivoFoto = document.getElementById('cad-arquivo-foto');
const previewCadastro = document.getElementById('preview-cadastro');
const msgCadastro = document.getElementById('msg-cadastro');

let marcaAtual = 'Todas';
let classeAtual = 'Todas';
let adminAtivo = false;
let imagemCadastroBase64 = '';
let itensAtuais = [];
let autoGaleriaTimer = null;
const comparador = new Map();

const CLASSES_SEM_POTENCIA = new Set(['Acessório', 'Coletes', 'Miras', 'BBs']);

function ehSemPotencia(classe) {
  return CLASSES_SEM_POTENCIA.has(classe);
}

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

function placeholderSvg() {
  return `
    <div class="sem-foto">
      <svg width="72" height="36" viewBox="0 0 120 50" fill="none" xmlns="http://www.w3.org/2000/svg">
        <path d="M10 22H78L88 18H112V24H92L86 28H64L60 40H48L50 28H30L24 38H12L16 28H10V22Z" fill="#60462b" stroke="#4b5836" stroke-width="2"/>
      </svg>
      <span>Sem foto cadastrada</span>
    </div>
  `;
}

function lerArquivoComoBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new Error('Erro ao ler imagem.'));
    reader.readAsDataURL(file);
  });
}

function buscarSpec(specs = {}, padrao) {
  for (const [k, v] of Object.entries(specs)) {
    if (padrao.test(k) && v && v !== '-') return v;
  }
  return '';
}

function gerarChipsCard(item) {
  if (!ehSemPotencia(item.classe)) {
    return `
      <div class="specs-rapidas">
        <div class="spec-chip">
          <span>Sistema</span>
          ${escapeHtml(item.especificacoes?.sistema || '-')}
        </div>
        <div class="spec-chip">
          <span>FPS</span>
          ${escapeHtml(item.fpsExibicao)}
        </div>
        <div class="spec-chip destaque-joule">
          <span>Energia</span>
          ${escapeHtml(item.jouleExibicao)}
        </div>
      </div>
    `;
  }

  const specs = item.especificacoes || {};
  const extras = [
    { label: 'Material', val: buscarSpec(specs, /material/i) },
    { label: 'Peso', val: buscarSpec(specs, /peso/i) },
    { label: 'Cor', val: buscarSpec(specs, /^cor/i) },
  ].filter((x) => x.val);

  if (!extras.length) return '';

  return `
    <div class="specs-rapidas">
      ${extras
        .map(
          (e) => `
          <div class="spec-chip">
            <span>${escapeHtml(e.label)}</span>
            ${escapeHtml(e.val)}
          </div>
        `
        )
        .join('')}
    </div>
  `;
}

async function carregarLista() {
  const params = new URLSearchParams({
    marca: marcaAtual,
    classe: classeAtual,
    busca: campoBusca.value.trim(),
    ordem: filtroOrdem.value,
  });

  const resposta = await fetch(`/api/equipamentos?${params.toString()}`);
  const dados = await resposta.json();

  adminAtivo = Boolean(dados.adminEnabled);
  if (btnAbrirCadastro) btnAbrirCadastro.classList.toggle('oculto', !adminAtivo);

  if (dados.resumoMarcas) {
    Object.entries(dados.resumoMarcas).forEach(([marca, qtd]) => {
      const el = document.getElementById(`cnt-${marca}`);
      if (el) el.textContent = qtd;
    });
  }

  if (dados.resumoClasses) {
    Object.entries(dados.resumoClasses).forEach(([cls, qtd]) => {
      const el = document.getElementById(`cls-${cls}`);
      if (el) el.textContent = qtd;
    });
  }

  itensAtuais = dados.itens || [];
  textoContagem.textContent = `Exibindo ${itensAtuais.length} equipamento(s) • Classe: ${classeAtual} • Marca: ${marcaAtual}`;
  renderizarCards(itensAtuais);
}

function renderizarCards(itens) {
  if (!itens.length) {
    grade.innerHTML = '<p style="color:var(--texto-sec)">Nenhum equipamento encontrado com esses filtros.</p>';
    return;
  }

  grade.innerHTML = itens
    .map((item) => {
      const fotoHtml = item.imagem
        ? `<img src="${escapeHtml(item.imagem)}" alt="${escapeHtml(item.nome)}" loading="lazy" />`
        : placeholderSvg();

      const estaComparando = comparador.has(item.id);
      const qtdAngulos = item.galeria?.length || 0;
      const seloMidia = item.modelo3d
        ? '3D GLB • PBR'
        : (qtdAngulos > 1 ? `${qtdAngulos} ângulos` : '2D');

      return `
        <article class="card">
          <div class="card-foto-box" data-acao="ficha" data-id="${escapeHtml(item.id)}">
            <span class="badge-marca">${escapeHtml(item.marca)}</span>
            <span class="badge-classe">${escapeHtml(item.classe)}</span>
            <span class="badge-360">${seloMidia}</span>
            ${fotoHtml}
          </div>
          <div class="card-corpo">
            <div>
              <div class="card-linha">${escapeHtml(item.linha || item.categoria || 'Padrão')}</div>
              <h3>${escapeHtml(item.nome)}</h3>
              ${gerarChipsCard(item)}
            </div>
            <div class="card-acoes">
              <button class="btn-primario" data-acao="ficha" data-id="${escapeHtml(item.id)}">
                ${item.modelo3d ? 'Visor 3D PBR & Ficha' : 'Inspecionar & Ficha'}
              </button>
              <button class="btn-comparar-card ${estaComparando ? 'selecionado' : ''}" data-acao="comparar" data-id="${escapeHtml(item.id)}">
                ${estaComparando ? '✓ Na lista' : '+ Comparar'}
              </button>
            </div>
          </div>
        </article>
      `;
    })
    .join('');
}

grade.addEventListener('mousemove', (e) => {
  const box = e.target.closest('.card-foto-box');
  if (!box) return;
  const img = box.querySelector('img');
  if (!img) return;
  const item = itensAtuais.find((i) => i.id === box.dataset.id);
  const rect = box.getBoundingClientRect();
  const xPct = Math.max(0, Math.min(100, ((e.clientX - rect.left) / rect.width) * 100));
  const yPct = Math.max(0, Math.min(100, ((e.clientY - rect.top) / rect.height) * 100));

  if (item?.galeria?.length > 1) {
    const idx = Math.min(item.galeria.length - 1, Math.floor((xPct / 100) * item.galeria.length));
    if (img.dataset.angIdx !== String(idx)) {
      img.dataset.angIdx = String(idx);
      img.src = item.galeria[idx];
    }
  }

  const rotY = ((xPct - 50) / 50) * 6;
  const rotX = ((50 - yPct) / 50) * 4;
  box.style.setProperty('--mx', `${xPct}%`);
  box.style.setProperty('--my', `${yPct}%`);
  img.style.transform = `rotateX(${rotX}deg) rotateY(${rotY}deg) scale(1.04)`;
});

grade.addEventListener('mouseout', (e) => {
  const box = e.target.closest('.card-foto-box');
  if (!box || box.contains(e.relatedTarget)) return;
  const img = box.querySelector('img');
  const item = itensAtuais.find((i) => i.id === box.dataset.id);
  if (img) {
    img.style.transform = '';
    if (item?.imagem) {
      img.dataset.angIdx = '0';
      img.src = item.imagem;
    }
  }
});

function pararAutoGaleria() {
  if (autoGaleriaTimer) {
    clearInterval(autoGaleriaTimer);
    autoGaleriaTimer = null;
  }
}

function iniciarVisor2DMultiAngulo(galeria) {
  pararAutoGaleria();
  const visor = document.getElementById('visor-interativo');
  const img = document.getElementById('visor-img-ativa');
  const anguloTag = document.getElementById('visor-angulo-tag');
  const btnAuto = document.getElementById('v-auto-360');
  if (!visor || !img) return;

  let indiceAtual = 0;
  let scale = 1;
  let tx = 0;
  let ty = 0;
  let arrastando = false;
  let startX = 0;
  let startY = 0;

  const atualizarThumbs = (idx) => {
    document.querySelectorAll('.thumb-btn').forEach((b, i) => b.classList.toggle('ativa', i === idx));
  };

  const aplicar = () => {
    if (anguloTag) {
      anguloTag.textContent = galeria.length > 1
        ? `Ângulo ${indiceAtual + 1}/${galeria.length}`
        : 'Zoom 2D (sem modelo .glb)';
    }
    img.style.transform = `translate(${tx}px, ${ty}px) scale(${scale})`;
  };

  visor.addEventListener('pointerdown', (e) => {
    arrastando = true;
    startX = e.clientX - tx;
    startY = e.clientY - ty;
    visor.setPointerCapture(e.pointerId);
  });

  visor.addEventListener('pointermove', (e) => {
    if (!arrastando) return;
    tx = e.clientX - startX;
    ty = e.clientY - startY;
    aplicar();
  });

  visor.addEventListener('pointerup', () => { arrastando = false; });
  visor.addEventListener('pointercancel', () => { arrastando = false; });

  visor.addEventListener('wheel', (e) => {
    e.preventDefault();
    const delta = e.deltaY < 0 ? 0.15 : -0.15;
    scale = Math.min(3.5, Math.max(0.75, Number((scale + delta).toFixed(2))));
    aplicar();
  }, { passive: false });

  document.querySelectorAll('.thumb-btn').forEach((btn, idx) => {
    btn.addEventListener('click', () => {
      pararAutoGaleria();
      btnAuto?.classList.remove('ativo');
      indiceAtual = idx;
      img.src = galeria[idx];
      atualizarThumbs(idx);
      aplicar();
    });
  });

  btnAuto?.addEventListener('click', () => {
    if (autoGaleriaTimer) {
      pararAutoGaleria();
      btnAuto.classList.remove('ativo');
      return;
    }
    if (galeria.length <= 1) return;
    btnAuto.classList.add('ativo');
    autoGaleriaTimer = setInterval(() => {
      indiceAtual = (indiceAtual + 1) % galeria.length;
      img.src = galeria[indiceAtual];
      atualizarThumbs(indiceAtual);
      aplicar();
    }, 900);
  });

  document.getElementById('v-zoom-in')?.addEventListener('click', () => { scale = Math.min(3.5, scale + 0.25); aplicar(); });
  document.getElementById('v-zoom-out')?.addEventListener('click', () => { scale = Math.max(0.75, scale - 0.25); aplicar(); });
  document.getElementById('v-reset')?.addEventListener('click', () => {
    pararAutoGaleria(); btnAuto?.classList.remove('ativo');
    scale = 1; tx = 0; ty = 0; indiceAtual = 0;
    if (galeria[0]) img.src = galeria[0];
    atualizarThumbs(0); aplicar();
  });

  aplicar();
}

function atualizarBarraComparacao() {
  const qtd = comparador.size;
  barraComparacao.classList.toggle('oculto', qtd === 0);
  compContador.textContent = `${qtd}/3 selecionado(s) para comparar`;
  compNomes.textContent = [...comparador.values()].map((i) => i.nome).join(' • ');
}

function alternarComparacao(id) {
  if (comparador.has(id)) comparador.delete(id);
  else {
    if (comparador.size >= 3) { alert('Você pode comparar até 3 equipamentos ao mesmo tempo.'); return; }
    const item = itensAtuais.find((i) => i.id === id);
    if (item) comparador.set(id, item);
  }
  atualizarBarraComparacao();
  renderizarCards(itensAtuais);
}

function abrirComparador() {
  const selecionados = [...comparador.values()];
  if (selecionados.length < 2) { alert('Selecione pelo menos 2 equipamentos para comparar.'); return; }
  corpoComparacao.innerHTML = `
    <div class="comp-grid">
      ${selecionados.map((item) => {
        const semPot = ehSemPotencia(item.classe);
        const linhas = semPot
          ? `
            <tr><td>Material</td><td><strong>${escapeHtml(buscarSpec(item.especificacoes, /material/i) || '-')}</strong></td></tr>
            <tr><td>Peso</td><td><strong>${escapeHtml(buscarSpec(item.especificacoes, /peso/i) || '-')}</strong></td></tr>
            <tr><td>Cor</td><td><strong>${escapeHtml(buscarSpec(item.especificacoes, /^cor/i) || '-')}</strong></td></tr>
          `
          : `
            <tr><td>FPS</td><td><strong>${escapeHtml(item.fpsExibicao)}</strong></td></tr>
            <tr><td>Energia</td><td><strong>${escapeHtml(item.jouleExibicao)}</strong></td></tr>
            <tr><td>Sistema</td><td><strong>${escapeHtml(item.especificacoes?.sistema || '-')}</strong></td></tr>
            <tr><td>Calibre</td><td><strong>${escapeHtml(item.especificacoes?.calibre || '6mm')}</strong></td></tr>
          `;
        return `
          <div class="comp-col">
            <div class="comp-col-img">
              ${item.imagem ? `<img src="${escapeHtml(item.imagem)}" alt="${escapeHtml(item.nome)}" />` : placeholderSvg()}
            </div>
            <span class="tag-multicam" style="font-size:10px;padding:3px 8px;">${escapeHtml(item.marca)} • ${escapeHtml(item.classe)}</span>
            <h3 style="font-size:15px;margin:6px 0 12px;">${escapeHtml(item.nome)}</h3>
            <table class="tabela-specs">${linhas}</table>
          </div>
        `;
      }).join('')}
    </div>
  `;
  modalComparacao.classList.remove('oculto');
}

async function abrirFicha(id) {
  pararAutoGaleria();
  const resposta = await fetch(`/api/equipamentos/${encodeURIComponent(id)}`);
  const item = await resposta.json();
  const galeria = item.galeria?.length ? item.galeria : (item.imagem ? [item.imagem] : []);
  const tem3d = Boolean(item.modelo3d);
  const semPot = ehSemPotencia(item.classe);

  const visorHtml = tem3d
    ? `
      <div class="visor-interativo" style="cursor:default;">
        <span class="visor-angulo-tag">3D glTF/GLB • PBR</span>
        <model-viewer
          src="${escapeHtml(item.modelo3d)}"
          alt="${escapeHtml(item.nome)}"
          camera-controls
          auto-rotate
          shadow-intensity="1"
          shadow-softness="0.85"
          tone-mapping="aces"
          exposure="1.05"
          environment-image="neutral"
          style="width:100%;height:100%;background:transparent;"
        ></model-viewer>
      </div>
      <div class="dica-visor">Modelo 3D PBR real • Arraste para girar 360° e use scroll para zoom</div>
    `
    : `
      <div class="visor-interativo" id="visor-interativo">
        <span class="visor-angulo-tag" id="visor-angulo-tag">Ângulo 1</span>
        ${galeria.length ? `<img id="visor-img-ativa" src="${escapeHtml(galeria[0])}" alt="${escapeHtml(item.nome)}" />` : placeholderSvg()}
      </div>
      ${galeria.length > 1
        ? `<div class="galeria-thumbs">${galeria.map((g, idx) => `<button type="button" class="thumb-btn ${idx === 0 ? 'ativa' : ''}"><img src="${escapeHtml(g)}" alt="Ângulo ${idx + 1}" /></button>`).join('')}</div>`
        : ''}
      <div class="visor-controles">
        ${galeria.length > 1 ? '<button type="button" class="btn-visor" id="v-auto-360">▶ Alternar Ângulos</button>' : ''}
        <button type="button" class="btn-visor" id="v-zoom-in">+ Zoom</button>
        <button type="button" class="btn-visor" id="v-zoom-out">- Zoom</button>
        <button type="button" class="btn-visor" id="v-reset">Resetar</button>
      </div>
      <div class="dica-visor">Arraste para mover no zoom • Para 360° real, envie um arquivo .glb PBR abaixo</div>
    `;

  const linhasSpecs = Object.entries(item.especificacoes || {})
    .filter(([chave, valor]) => {
      if (!valor || valor === '-') return false;
      if (semPot && /^(sistema|velocidade_fps|energia_joules)$/i.test(chave)) return false;
      return true;
    })
    .map(([chave, valor]) => `<tr><td>${escapeHtml(chave.replace(/_/g, ' '))}</td><td><strong>${escapeHtml(valor)}</strong></td></tr>`)
    .join('');

  const controlesAdmin = adminAtivo
    ? `
      <div style="margin:10px 0 14px;display:flex;flex-wrap:wrap;align-items:center;gap:10px;">
        <label style="font-size:12px;color:var(--texto-sec);">Classe:</label>
        <select id="select-alterar-classe" style="background:#141511;color:#f1efe7;border:1px solid rgba(154,143,99,0.45);padding:6px 10px;border-radius:8px;font-size:13px;">
          ${['Assault', 'DMR', 'GBBR', 'Sniper', 'Pistola', 'Miras', 'BBs', 'Coletes', 'Acessório']
            .map((c) => `<option value="${c}" ${item.classe === c ? 'selected' : ''}>${c}</option>`).join('')}
        </select>
        ${semPot ? '' : `
          <input type="text" id="input-fps-manual" placeholder="FPS (ex: 390 FPS)" style="width:125px;background:#141511;color:#f1efe7;border:1px solid rgba(154,143,99,0.45);padding:6px 8px;border-radius:8px;font-size:12px;" />
          <input type="text" id="input-joule-manual" placeholder="Joules (ex: 1.4 J)" style="width:120px;background:#141511;color:#f1efe7;border:1px solid rgba(154,143,99,0.45);padding:6px 8px;border-radius:8px;font-size:12px;" />
          <button type="button" id="btn-salvar-potencia" class="btn-secundario">Salvar FPS/J</button>
        `}
      </div>
    `
    : '';

  const chipsModal = semPot
    ? ''
    : `
      <div class="specs-rapidas" style="margin-bottom:12px;">
        <div class="spec-chip"><span>FPS</span>${escapeHtml(item.fpsExibicao)}</div>
        <div class="spec-chip destaque-joule"><span>Energia</span>${escapeHtml(item.jouleExibicao)}</div>
        <div class="spec-chip"><span>Sistema</span>${escapeHtml(item.especificacoes?.sistema || '-')}</div>
      </div>
    `;

  const blocoUpload = adminAtivo
    ? `
      <div class="upload-inline">
        <label><strong>Modelo 3D PBR (.glb / .gltf otimizado):</strong></label>
        <input type="file" id="input-modelo-3d" accept=".glb,.gltf" />
        <span id="msg-modelo-3d" class="msg-status"></span>

        <label style="margin-top:6px;">Puxar foto 2D da internet (URL):</label>
        <div style="display:flex;gap:6px;">
          <input type="url" id="input-url-foto" placeholder="https://..." style="flex:1;background:#141511;color:#f1efe7;border:1px solid rgba(154,143,99,0.4);padding:7px 9px;border-radius:8px;font-size:13px;" />
          <button type="button" id="btn-puxar-url" class="btn-secundario">Puxar</button>
        </div>
        <label style="margin-top:4px;">Ou enviar foto 2D do computador:</label>
        <input type="file" id="input-trocar-foto" accept="image/png,image/jpeg,image/webp" />
        <span id="msg-troca-foto" class="msg-status"></span>
      </div>
    `
    : '';

  modalCorpo.innerHTML = `
    <div class="ficha-layout">
      <div class="ficha-foto-box">
        ${visorHtml}
        ${blocoUpload}
      </div>
      <div>
        <span class="tag-multicam" style="margin-bottom:8px;">${escapeHtml(item.marca)} • ${escapeHtml(item.classe)}</span>
        <h2>${escapeHtml(item.nome)}</h2>
        <p style="color:var(--texto-sec);font-size:13px;margin:4px 0 8px;">Linha: ${escapeHtml(item.linha || '-')}</p>
        ${controlesAdmin}
        ${chipsModal}
        <table class="tabela-specs">${linhasSpecs}</table>
      </div>
    </div>
  `;

  if (!tem3d) iniciarVisor2DMultiAngulo(galeria);

  if (adminAtivo) {
    document.getElementById('select-alterar-classe').addEventListener('change', async (e) => {
      await fetch(`/api/equipamentos/${encodeURIComponent(item.id)}/classe`, {
        method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ classe: e.target.value }),
      });
      await abrirFicha(item.id); await carregarLista();
    });

    document.getElementById('btn-salvar-potencia')?.addEventListener('click', async () => {
      const fps = document.getElementById('input-fps-manual').value;
      const joules = document.getElementById('input-joule-manual').value;
      await fetch(`/api/equipamentos/${encodeURIComponent(item.id)}/potencia`, {
        method: 'PATCH', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ fps: fps || undefined, joules: joules || undefined }),
      });
      await abrirFicha(item.id); await carregarLista();
    });

    const msg3d = document.getElementById('msg-modelo-3d');
    document.getElementById('input-modelo-3d').addEventListener('change', async (e) => {
      const arquivo = e.target.files[0];
      if (!arquivo) return;
      const ext = arquivo.name.split('.').pop().toLowerCase();
      msg3d.textContent = 'Enviando modelo 3D PBR...';
      try {
        const resp = await fetch(`/api/equipamentos/${encodeURIComponent(item.id)}/modelo3d?ext=${encodeURIComponent(ext)}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/octet-stream' },
          body: arquivo,
        });
        const dados = await resp.json();
        if (!resp.ok) throw new Error(dados.erro || 'Erro ao enviar .glb');
        await abrirFicha(item.id);
        await carregarLista();
      } catch (err) { msg3d.textContent = err.message; }
    });

    const msgTroca = document.getElementById('msg-troca-foto');
    document.getElementById('btn-puxar-url').addEventListener('click', async () => {
      const url = document.getElementById('input-url-foto').value.trim();
      if (!url) { msgTroca.textContent = 'Cole uma URL primeiro.'; return; }
      msgTroca.textContent = 'Baixando foto da internet...';
      try {
        const resp = await fetch(`/api/equipamentos/${encodeURIComponent(item.id)}/imagem`, {
          method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ imagemUrl: url }),
        });
        const dados = await resp.json();
        if (!resp.ok) throw new Error(dados.erro || 'Falha ao baixar imagem.');
        await abrirFicha(item.id); await carregarLista();
      } catch (err) { msgTroca.textContent = err.message; }
    });

    document.getElementById('input-trocar-foto').addEventListener('change', async (e) => {
      const arquivo = e.target.files[0];
      if (!arquivo) return;
      msgTroca.textContent = 'Enviando foto...';
      try {
        const base64 = await lerArquivoComoBase64(arquivo);
        const resp = await fetch(`/api/equipamentos/${encodeURIComponent(item.id)}/imagem`, {
          method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ imagemBase64: base64 }),
        });
        const dados = await resp.json();
        if (!resp.ok) throw new Error(dados.erro || 'Falha ao salvar imagem.');
        await abrirFicha(item.id); await carregarLista();
      } catch (err) { msgTroca.textContent = err.message; }
    });
  }

  modal.classList.remove('oculto');
}

grade.addEventListener('click', (e) => {
  const btnComp = e.target.closest('[data-acao="comparar"]');
  if (btnComp) return alternarComparacao(btnComp.dataset.id);
  const btnFicha = e.target.closest('[data-acao="ficha"]');
  if (btnFicha) return abrirFicha(btnFicha.dataset.id);
});

abasMarca.addEventListener('click', (e) => {
  const aba = e.target.closest('.aba');
  if (!aba) return;
  document.querySelectorAll('.aba').forEach((b) => b.classList.remove('ativa'));
  aba.classList.add('ativa'); marcaAtual = aba.dataset.marca; carregarLista();
});

abasClasse.addEventListener('click', (e) => {
  const pill = e.target.closest('.classe-pill');
  if (!pill) return;
  document.querySelectorAll('.classe-pill').forEach((p) => p.classList.remove('ativa'));
  pill.classList.add('ativa'); classeAtual = pill.dataset.classe; carregarLista();
});

campoBusca.addEventListener('input', carregarLista);
filtroOrdem.addEventListener('change', carregarLista);
btnLimparComp.addEventListener('click', () => { comparador.clear(); atualizarBarraComparacao(); renderizarCards(itensAtuais); });
btnAbrirComp.addEventListener('click', abrirComparador);

function fecharModalFicha() { pararAutoGaleria(); modal.classList.add('oculto'); }
fecharModal.addEventListener('click', fecharModalFicha);
fecharComparacao.addEventListener('click', () => modalComparacao.classList.add('oculto'));
modal.addEventListener('click', (e) => { if (e.target === modal) fecharModalFicha(); });
modalComparacao.addEventListener('click', (e) => { if (e.target === modalComparacao) modalComparacao.classList.add('oculto'); });
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') { fecharModalFicha(); modalComparacao.classList.add('oculto'); modalCadastro.classList.add('oculto'); }
});

btnAbrirCadastro.addEventListener('click', () => { msgCadastro.textContent = ''; modalCadastro.classList.remove('oculto'); });
fecharCadastro.addEventListener('click', () => modalCadastro.classList.add('oculto'));
modalCadastro.addEventListener('click', (e) => { if (e.target === modalCadastro) modalCadastro.classList.add('oculto'); });

cadArquivoFoto.addEventListener('change', async (e) => {
  const arquivo = e.target.files[0];
  if (!arquivo) { imagemCadastroBase64 = ''; previewCadastro.classList.add('oculto'); return; }
  imagemCadastroBase64 = await lerArquivoComoBase64(arquivo);
  previewCadastro.src = imagemCadastroBase64;
  previewCadastro.classList.remove('oculto');
});

formCadastro.addEventListener('submit', async (e) => {
  e.preventDefault();
  msgCadastro.textContent = 'Salvando...';
  const fd = new FormData(formCadastro);
  const payload = {
    marca: fd.get('marca'), classe: fd.get('classe'), categoria: fd.get('classe'),
    linha: fd.get('linha'), nome: fd.get('nome'), imagemUrl: fd.get('imagemUrl'), imagemBase64: imagemCadastroBase64,
    especificacoes: {
      calibre: fd.get('calibre'), velocidade_fps: fd.get('velocidade_fps'), energia_joules: fd.get('energia_joules'),
      sistema: fd.get('sistema'), gearbox: fd.get('gearbox'), hop_up: fd.get('hop_up'),
      material: fd.get('material'), capacidade_magazine: fd.get('capacidade_magazine'),
      peso_g: fd.get('peso_g'), comprimento_mm: fd.get('comprimento_mm'), bateria_recomendada: fd.get('bateria_recomendada'),
    },
  };
  try {
    const resp = await fetch('/api/equipamentos', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
    const dados = await resp.json();
    if (!resp.ok) throw new Error(dados.erro || 'Erro ao cadastrar.');
    formCadastro.reset(); imagemCadastroBase64 = ''; previewCadastro.classList.add('oculto'); modalCadastro.classList.add('oculto');
    await carregarLista();
  } catch (err) { msgCadastro.textContent = err.message; }
});

carregarLista();