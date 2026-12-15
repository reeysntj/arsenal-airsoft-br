require('dotenv').config();
const express = require('express');
const path = require('path');
const fs = require('fs');

const app = express();
const PORT = process.env.PORT || 3000;
// Public deployments are read-only. Local administration requires explicit opt-in.
const ENABLE_ADMIN = process.env.NODE_ENV !== 'production' && process.env.ENABLE_ADMIN === 'true';

const DATA_FILE = path.join(__dirname, 'data', 'equipamentos.json');
const IMAGES_DIR = path.join(__dirname, 'public', 'images', 'equipamentos');
const MODELS_DIR = path.join(__dirname, 'public', 'models');

fs.mkdirSync(IMAGES_DIR, { recursive: true });
fs.mkdirSync(MODELS_DIR, { recursive: true });

app.disable('x-powered-by');
app.use('/api', (req, res, next) => {
  if (!ENABLE_ADMIN && !['GET', 'HEAD', 'OPTIONS'].includes(req.method)) {
    return res.status(403).json({ erro: 'Modo administrativo desativado.' });
  }
  next();
});
app.use(express.json({ limit: '15mb' }));
app.use(express.static(path.join(__dirname, 'public')));

const CLASSES_VALIDAS = [
  'Assault', 'DMR', 'GBBR', 'Sniper', 'Pistola', 'Miras', 'BBs', 'Coletes', 'Acessório'
];

function carregarEquipamentos() {
  const raw = fs.readFileSync(DATA_FILE, 'utf-8').replace(/^\uFEFF/, '');
  return JSON.parse(raw);
}

function salvarEquipamentos(itens) {
  fs.writeFileSync(DATA_FILE, JSON.stringify(itens, null, 2), 'utf-8');
}

function gerarSlug(texto) {
  return String(texto || 'item')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function salvarImagemBase64(dataUrl, prefixo) {
  const match = String(dataUrl).match(/^data:image\/(png|jpeg|jpg|webp);base64,(.+)$/i);
  if (!match) throw new Error('Formato de imagem inválido. Use PNG, JPG ou WEBP.');
  const ext = match[1].toLowerCase() === 'jpeg' ? 'jpg' : match[1].toLowerCase();
  const buffer = Buffer.from(match[2], 'base64');
  const nomeArquivo = `${gerarSlug(prefixo)}-${Date.now()}.${ext}`;
  fs.writeFileSync(path.join(IMAGES_DIR, nomeArquivo), buffer);
  return `/images/equipamentos/${nomeArquivo}`;
}

function extrairMetaImagem(html, baseUrl) {
  const padroes = [
    /<meta[^>]+(?:property|name)=["'](?:og:image|twitter:image)["'][^>]+content=["']([^"']+)["']/i,
    /<meta[^>]+content=["']([^"']+)["'][^>]+(?:property|name)=["'](?:og:image|twitter:image)["']/i,
  ];
  for (const regex of padroes) {
    const match = html.match(regex);
    if (match && match[1]) return new URL(match[1].replace(/&amp;/g, '&').trim(), baseUrl).href;
  }
  return null;
}

function extensaoPorContentType(contentType) {
  const tipo = (contentType || '').split(';')[0].trim().toLowerCase();
  const mapa = {
    'image/jpeg': 'jpg', 'image/jpg': 'jpg', 'image/png': 'png',
    'image/webp': 'webp', 'image/avif': 'avif', 'image/gif': 'gif',
  };
  return mapa[tipo] || null;
}

async function baixarImagemDaWeb(urlInformada, prefixo) {
  let parsed;
  try { parsed = new URL(urlInformada); } catch { throw new Error('URL inválida.'); }
  if (!['http:', 'https:'].includes(parsed.protocol)) throw new Error('Use uma URL http:// ou https://');

  const headers = {
    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
    Accept: 'text/html,application/xhtml+xml,image/*;q=0.9,*/*;q=0.8',
  };

  let resp = await fetch(parsed.href, { headers, redirect: 'follow' });
  if (!resp.ok) throw new Error(`O site respondeu com erro HTTP ${resp.status}.`);

  let contentType = resp.headers.get('content-type') || '';
  if (contentType.includes('text/html')) {
    const html = await resp.text();
    const imgUrl = extrairMetaImagem(html, resp.url);
    if (!imgUrl) throw new Error('Não foi possível achar a foto na página. Cole o link direto da imagem.');
    resp = await fetch(imgUrl, { headers, redirect: 'follow' });
    if (!resp.ok) throw new Error(`Erro ao baixar a foto encontrada (HTTP ${resp.status}).`);
    contentType = resp.headers.get('content-type') || '';
  }

  const ext = extensaoPorContentType(contentType);
  if (!ext) throw new Error('O link informado não retornou uma imagem válida (JPG/PNG/WEBP).');

  const buffer = Buffer.from(await resp.arrayBuffer());
  const nomeArquivo = `${gerarSlug(prefixo)}-${Date.now()}.${ext}`;
  fs.writeFileSync(path.join(IMAGES_DIR, nomeArquivo), buffer);
  return `/images/equipamentos/${nomeArquivo}`;
}

function classificarEquipamento(item) {
  if (item.classe && CLASSES_VALIDAS.includes(item.classe)) return item.classe;
  return 'Assault';
}

function extrairFpsEJoules(specs = {}) {
  let fpsStr = '';
  let jouleStr = '';
  let fpsNumerico = 0;
  let jouleNumerico = 0;

  for (const [k, v] of Object.entries(specs)) {
    const chave = k.toLowerCase();
    const val = String(v || '').trim();
    if (!val || val === '-') continue;
    if (!fpsStr && /(fps|velocidade|velocity|muzzle|m\/s)/i.test(chave)) fpsStr = val;
    if (!jouleStr && /(joule|energia|energy|power)/i.test(chave)) jouleStr = val;
  }

  if (fpsStr) {
    const nums = [...fpsStr.matchAll(/(\d+(?:[.,]\d+)?)/g)].map((m) => parseFloat(m[1].replace(',', '.')));
    if (nums.length) {
      const maior = Math.max(...nums);
      if (/m\/s|mps/i.test(fpsStr) && !/fps/i.test(fpsStr) && maior < 250) {
        fpsNumerico = Math.round(maior * 3.28084);
        fpsStr = `${fpsNumerico} FPS (${maior} m/s)`;
      } else {
        fpsNumerico = Math.round(maior);
      }
    }
  }

  if (jouleStr) {
    const m = jouleStr.match(/(\d+(?:[.,]\d+)?)/);
    if (m) jouleNumerico = parseFloat(m[1].replace(',', '.'));
  }

  if (fpsNumerico > 0 && jouleNumerico === 0) {
    const ms = fpsNumerico * 0.3048;
    jouleNumerico = Number((0.5 * 0.0002 * ms * ms).toFixed(2));
    jouleStr = `~${jouleNumerico.toFixed(2)} J (0,20g)`;
  } else if (jouleNumerico > 0 && fpsNumerico === 0) {
    const ms = Math.sqrt((2 * jouleNumerico) / 0.0002);
    fpsNumerico = Math.round(ms * 3.28084);
    fpsStr = `~${fpsNumerico} FPS (0,20g)`;
  }

  return {
    fpsExibicao: fpsStr || 'Não informado',
    jouleExibicao: jouleStr || 'Não informado',
    fpsNumerico,
    jouleNumerico,
  };
}

function enriquecerItem(item) {
  const classe = classificarEquipamento(item);
  const { fpsExibicao, jouleExibicao, fpsNumerico, jouleNumerico } = extrairFpsEJoules(item.especificacoes);
  const galeria = Array.isArray(item.galeria) && item.galeria.length
    ? item.galeria
    : (item.imagem ? [item.imagem] : []);
  return {
    ...item,
    classe,
    galeria,
    modelo3d: item.modelo3d || '',
    fpsExibicao,
    jouleExibicao,
    fpsNumerico,
    jouleNumerico,
  };
}

app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', env: process.env.NODE_ENV || 'development', adminEnabled: ENABLE_ADMIN });
});

app.get('/api/equipamentos', (req, res) => {
  try {
    const { marca, classe, busca, ordem } = req.query;
    const todos = carregarEquipamentos().map(enriquecerItem);

    const resumoMarcas = {
      Todas: todos.length,
      Rossi: todos.filter((i) => i.marca.toLowerCase() === 'rossi').length,
      Krytac: todos.filter((i) => i.marca.toLowerCase() === 'krytac').length,
      VFC: todos.filter((i) => i.marca.toLowerCase() === 'vfc').length,
    };

    const resumoClasses = { Todas: todos.length };
    for (const c of CLASSES_VALIDAS) {
      resumoClasses[c] = todos.filter((i) => i.classe === c).length;
    }

    let itens = [...todos];
    if (marca && marca !== 'Todas') itens = itens.filter((i) => i.marca.toLowerCase() === marca.toLowerCase());
    if (classe && classe !== 'Todas') itens = itens.filter((i) => i.classe.toLowerCase() === classe.toLowerCase());
    if (busca) {
      const termo = busca.toLowerCase();
      itens = itens.filter(
        (i) =>
          i.nome.toLowerCase().includes(termo) ||
          i.marca.toLowerCase().includes(termo) ||
          i.classe.toLowerCase().includes(termo) ||
          (i.linha && i.linha.toLowerCase().includes(termo))
      );
    }

    if (ordem === 'fps-desc') itens.sort((a, b) => b.fpsNumerico - a.fpsNumerico);
    else if (ordem === 'fps-asc') itens.sort((a, b) => (a.fpsNumerico || 9999) - (b.fpsNumerico || 9999));
    else if (ordem === 'nome') itens.sort((a, b) => a.nome.localeCompare(b.nome));

    res.json({ itens, resumoMarcas, resumoClasses, adminEnabled: ENABLE_ADMIN });
  } catch {
    res.status(500).json({ erro: 'Erro ao carregar catálogo.' });
  }
});

app.get('/api/equipamentos/:id', (req, res) => {
  try {
    const todos = carregarEquipamentos().map(enriquecerItem);
    const encontrado = todos.find((item) => item.id === req.params.id);
    if (!encontrado) return res.status(404).json({ erro: 'Equipamento não encontrado.' });
    res.json(encontrado);
  } catch {
    res.status(500).json({ erro: 'Erro ao buscar equipamento.' });
  }
});

app.patch('/api/equipamentos/:id/classe', (req, res) => {
  if (!ENABLE_ADMIN) return res.status(403).json({ erro: 'Modo administrativo desativado.' });
  try {
    const { classe } = req.body;
    if (!CLASSES_VALIDAS.includes(classe)) return res.status(400).json({ erro: 'Classe inválida.' });
    const itens = carregarEquipamentos();
    const idx = itens.findIndex((i) => i.id === req.params.id);
    if (idx === -1) return res.status(404).json({ erro: 'Equipamento não encontrado.' });
    itens[idx].classe = classe;
    salvarEquipamentos(itens);
    res.json(enriquecerItem(itens[idx]));
  } catch {
    res.status(500).json({ erro: 'Erro ao atualizar classe.' });
  }
});

app.patch('/api/equipamentos/:id/potencia', (req, res) => {
  if (!ENABLE_ADMIN) return res.status(403).json({ erro: 'Modo administrativo desativado.' });
  try {
    const { fps, joules } = req.body;
    const itens = carregarEquipamentos();
    const idx = itens.findIndex((i) => i.id === req.params.id);
    if (idx === -1) return res.status(404).json({ erro: 'Equipamento não encontrado.' });
    itens[idx].especificacoes = itens[idx].especificacoes || {};
    if (fps !== undefined) itens[idx].especificacoes.velocidade_fps = String(fps).trim();
    if (joules !== undefined) itens[idx].especificacoes.energia_joules = String(joules).trim();
    salvarEquipamentos(itens);
    res.json(enriquecerItem(itens[idx]));
  } catch {
    res.status(500).json({ erro: 'Erro ao atualizar FPS/Joules.' });
  }
});

// Upload binário direto de modelo .glb / .gltf PBR (até 80MB)
app.post(
  '/api/equipamentos/:id/modelo3d',
  express.raw({ type: 'application/octet-stream', limit: '80mb' }),
  (req, res) => {
    if (!ENABLE_ADMIN) return res.status(403).json({ erro: 'Modo administrativo desativado.' });
    try {
      const ext = String(req.query.ext || 'glb').toLowerCase();
      if (!['glb', 'gltf'].includes(ext)) {
        return res.status(400).json({ erro: 'Formato inválido. Envie arquivo .glb ou .gltf.' });
      }
      if (!req.body || !req.body.length) {
        return res.status(400).json({ erro: 'Arquivo vazio.' });
      }

      const itens = carregarEquipamentos();
      const idx = itens.findIndex((i) => i.id === req.params.id);
      if (idx === -1) return res.status(404).json({ erro: 'Equipamento não encontrado.' });

      const nomeArq = `${gerarSlug(itens[idx].id)}-${Date.now()}.${ext}`;
      fs.writeFileSync(path.join(MODELS_DIR, nomeArq), req.body);
      itens[idx].modelo3d = `/models/${nomeArq}`;
      salvarEquipamentos(itens);

      res.json(enriquecerItem(itens[idx]));
    } catch (error) {
      res.status(400).json({ erro: error.message || 'Erro ao salvar modelo 3D.' });
    }
  }
);

app.post('/api/equipamentos', async (req, res) => {
  if (!ENABLE_ADMIN) return res.status(403).json({ erro: 'Modo administrativo desativado.' });
  try {
    const { nome, marca, linha, classe, categoria, imagemBase64, imagemUrl, especificacoes } = req.body;
    if (!nome || !marca || !(classe || categoria)) {
      return res.status(400).json({ erro: 'Nome, marca e classe são obrigatórios.' });
    }
    let caminhoImagem = '';
    if (imagemBase64) caminhoImagem = salvarImagemBase64(imagemBase64, `${marca}-${nome}`);
    else if (imagemUrl && imagemUrl.trim()) caminhoImagem = await baixarImagemDaWeb(imagemUrl.trim(), `${marca}-${nome}`);

    const itens = carregarEquipamentos();
    const novoItem = {
      id: `${gerarSlug(marca)}-${gerarSlug(nome)}-${Date.now().toString().slice(-4)}`,
      marca: marca.trim(),
      linha: (linha || '').trim(),
      classe: (classe || 'Assault').trim(),
      categoria: (categoria || classe || 'Assault').trim(),
      nome: nome.trim(),
      imagem: caminhoImagem,
      galeria: caminhoImagem ? [caminhoImagem] : [],
      modelo3d: '',
      especificacoes: especificacoes || {},
    };
    itens.unshift(novoItem);
    salvarEquipamentos(itens);
    res.status(201).json(enriquecerItem(novoItem));
  } catch (error) {
    res.status(400).json({ erro: error.message || 'Erro ao salvar equipamento.' });
  }
});

app.post('/api/equipamentos/:id/imagem', async (req, res) => {
  if (!ENABLE_ADMIN) return res.status(403).json({ erro: 'Modo administrativo desativado.' });
  try {
    const { imagemBase64, imagemUrl } = req.body;
    const itens = carregarEquipamentos();
    const indice = itens.findIndex((item) => item.id === req.params.id);
    if (indice === -1) return res.status(404).json({ erro: 'Equipamento não encontrado.' });

    const prefixo = `${itens[indice].marca}-${itens[indice].nome}`;
    let novaFoto = '';
    if (imagemBase64) novaFoto = salvarImagemBase64(imagemBase64, prefixo);
    else if (imagemUrl && imagemUrl.trim()) novaFoto = await baixarImagemDaWeb(imagemUrl.trim(), prefixo);
    else return res.status(400).json({ erro: 'Envie uma imagem ou informe uma URL.' });

    itens[indice].imagem = novaFoto;
    const gal = Array.isArray(itens[indice].galeria) ? itens[indice].galeria : [];
    if (!gal.includes(novaFoto)) gal.unshift(novaFoto);
    itens[indice].galeria = gal;

    salvarEquipamentos(itens);
    res.json(enriquecerItem(itens[indice]));
  } catch (error) {
    res.status(400).json({ erro: error.message || 'Erro ao atualizar imagem.' });
  }
});

if (require.main === module) {
  const host = ENABLE_ADMIN ? '127.0.0.1' : '0.0.0.0';
  app.listen(PORT, host, () => {
    console.log(`Servidor rodando em http://${host}:${PORT}`);
  });
}

module.exports = app;
