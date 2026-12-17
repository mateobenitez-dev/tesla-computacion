// Catálogo en vivo desde la web de Tesla Computación (repo mateobenitez-dev/tesla-computacion).
// Usa las APIs públicas de solo lectura: /api/products y /api/pcs-armadas.
// Los PRECIOS SE DESCARTAN acá, antes de llegar al modelo: el bot no puede darlos aunque quiera.
import fs from 'node:fs';

const CATEGORIA_LABEL = {
  uso: 'Uso / Perfil',
  cpu: 'Procesadores (CPU)',
  gpu: 'Placas de video (GPU)',
  gabinete: 'Gabinetes',
  fuente: 'Fuentes',
  mother: 'Motherboards',
  cooler: 'Coolers / Refrigeración',
  almacenamiento: 'Almacenamiento',
  ram: 'Memorias RAM',
  perifericos: 'Agregados / Periféricos',
};
const GAMA_LABEL = { baja: 'entrada', media: 'media', alta: 'alta' };

function stockLabel(stock) {
  if (stock <= 0) return 'agotado';
  if (stock === 1) return 'última unidad';
  return 'disponible';
}

function clean(s) {
  return String(s ?? '').replace(/\s+/g, ' ').trim();
}

export function formatCatalog({ productos = [], pcs = [] }) {
  const lines = [];
  const visibles = productos.filter((p) => p.categoria !== 'uso');
  const porCat = {};
  for (const p of visibles) (porCat[p.categoria] ||= []).push(p);

  if (pcs.length) {
    lines.push('### PCs armadas (combos listos)');
    for (const pc of pcs) {
      lines.push(`- ${clean(pc.nombre)} [${stockLabel(pc.stock)}]${pc.componentes ? ` — componentes: ${clean(pc.componentes)}` : ''}`);
    }
  }
  for (const [cat, items] of Object.entries(porCat)) {
    lines.push(`### ${CATEGORIA_LABEL[cat] || cat}`);
    for (const p of items) {
      const specs = p.specs ? ` — ${clean(p.specs)}` : '';
      const gama = p.gama ? `, gama ${GAMA_LABEL[p.gama] || p.gama}` : '';
      const igpu = p.categoria === 'cpu' ? (Number(p.has_igpu) ? ', con gráficos integrados' : ', sin gráficos integrados') : '';
      lines.push(`- ${clean(p.nombre)} [${stockLabel(p.stock)}${gama}${igpu}]${specs}`);
    }
  }
  return lines.join('\n');
}

export function createCatalog(config, log = console) {
  let cache = { text: '', at: 0 };

  async function fetchJson(url) {
    const res = await fetch(url, { signal: AbortSignal.timeout(10_000) });
    if (!res.ok) throw new Error(`${url} -> HTTP ${res.status}`);
    return res.json();
  }

  async function load() {
    if (config.catalogFixture) {
      return JSON.parse(fs.readFileSync(config.catalogFixture, 'utf8'));
    }
    if (!config.catalogApiBase) return null;
    const base = config.catalogApiBase.replace(/\/$/, '');
    const [productos, pcs] = await Promise.all([fetchJson(`${base}/api/products`), fetchJson(`${base}/api/pcs-armadas`)]);
    return { productos, pcs };
  }

  return async function getCatalogText() {
    if (cache.text && Date.now() - cache.at < config.catalogTtlMs) return cache.text;
    try {
      const data = await load();
      if (!data) return '';
      cache = { text: formatCatalog(data), at: Date.now() };
    } catch (err) {
      log.error?.(`No se pudo actualizar el catálogo (uso la última copia): ${err.message}`);
    }
    return cache.text;
  };
}
