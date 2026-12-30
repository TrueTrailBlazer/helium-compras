// --- Constantes e dados iniciais de Compras & Planejamento ---
export const CHECK_COL_WIDTH = '4%';
export const CHECK_COL_WIDTH_PX = 46;
export const MIN_COL_WIDTH_PX = 80;

export const COLUMN_DEFS = {
  priority: { key: 'priority', label: 'Prioridade', width: '8%', sortable: true },
  horizon: { key: 'horizon', label: 'Horizonte', width: '8%', sortable: true },
  item: { key: 'item', label: 'Item', width: '16%', sortable: true },
  value: { key: 'value', label: 'Valor Estimado', width: '9%', sortable: true, align: 'right' },
  category: { key: 'category', label: 'Categoria', width: '11%', sortable: true },
  status: { key: 'status', label: 'Status', width: '11%', sortable: true },
  targetDate: { key: 'targetDate', label: 'Data Alvo', width: '9%', sortable: true },
  link: { key: 'link', label: 'Link / Onde Comprar', width: '12%', sortable: false },
  notes: { key: 'notes', label: 'Notas', width: '12%', sortable: false },
};

export const DEFAULT_COL_ORDER = [
  'priority',
  'horizon',
  'item',
  'value',
  'category',
  'status',
  'targetDate',
  'link',
  'notes',
];

export const HORIZON_OPTIONS = [
  { value: 'now', label: 'Agora', color: 'green', rank: 1 },
  { value: 'soon', label: 'Em breve', color: 'amber', rank: 2 },
  { value: 'goal', label: 'Meta', color: 'purple', rank: 3 },
];

export const VIEW_MODES = ['table', 'board'];

export const CUSTOM_COL_TYPES = {
  text: { label: 'Texto', color: 'gray' },
  number: { label: 'Número', color: 'blue' },
  currency: { label: 'Moeda (R$)', color: 'green' },
  date: { label: 'Data', color: 'purple' },
  link: { label: 'Link', color: 'orange' },
};

export const DATE_FORMATS = [
  { id: 'long', label: 'Por extenso', example: '7 de dezembro de 2026' },
  { id: 'short', label: 'Numérica completa', example: '07/12/2026' },
  { id: 'medium', label: 'Curta com mês', example: '07 dez 2026' },
  { id: 'shortNoYear', label: 'Dia e mês', example: '07/12' },
  { id: 'iso', label: 'ISO (AAAA-MM-DD)', example: '2026-12-07' },
];

export const ALL_COLORS = ['blue', 'purple', 'orange', 'green', 'red', 'amber', 'pink', 'gray'];

export const PRIORITY_OPTIONS = [
  { value: 'Essencial', color: 'red', rank: 1 },
  { value: 'Importante', color: 'amber', rank: 2 },
  { value: 'Desejo', color: 'gray', rank: 3 },
];

export const STATUS_OPTIONS = [
  { value: 'Pesquisando / Cotando', color: 'amber', rank: 1 },
  { value: 'Desejo / Ideia', color: 'gray', rank: 2 },
  { value: 'Comprado', color: 'green', rank: 3 },
];

export const DEFAULT_CATEGORIES = [
  { name: 'Documentos & Serviços', color: 'blue' },
  { name: 'Casa & Eletros', color: 'purple' },
  { name: 'Pessoal & Tecnologia', color: 'orange' },
];

// Seed inicial exato da tabela do Notion (soma = R$ 5.620,00)
export const SEED_ITEMS = [
  {
    id: 'seed-1',
    priority: 'Essencial',
    horizon: 'goal',
    item: 'CNH (Autoescola)',
    value: 2400,
    category: 'Documentos & Serviços',
    status: 'Pesquisando / Cotando',
    targetDate: '',
    link: 'Olhar autoescola guaicurus',
    notes: 'Documentacao necessaria para habilitacao e deslocamento.',
  },
  {
    id: 'seed-2',
    priority: 'Importante',
    horizon: 'goal',
    item: 'Geladeira',
    value: 750,
    category: 'Casa & Eletros',
    status: 'Pesquisando / Cotando',
    targetDate: '2026-12-07',
    link: 'ms.olx.com.br/mat...199348',
    notes: '',
  },
  {
    id: 'seed-3',
    priority: 'Desejo',
    horizon: 'soon',
    item: 'SSD 512gb',
    value: 450,
    category: 'Pessoal & Tecnologia',
    status: 'Desejo / Ideia',
    targetDate: '',
    link: '',
    notes: '',
  },
  {
    id: 'seed-4',
    priority: 'Essencial',
    horizon: 'goal',
    item: 'Fogão',
    value: 445,
    category: 'Casa & Eletros',
    status: 'Pesquisando / Cotando',
    targetDate: '2026-12-07',
    link: 'ms.olx.com.br/mat...023745',
    notes: 'Comparar modelos de 4 e 5 bocas com acendimento automatico. (Seminovos)',
  },
  {
    id: 'seed-5',
    priority: 'Desejo',
    horizon: 'goal',
    item: 'Dock station Dell',
    value: 400,
    category: 'Pessoal & Tecnologia',
    status: 'Desejo / Ideia',
    targetDate: '',
    link: 'Olhar OLX no país inteiro',
    notes: '',
  },
  {
    id: 'seed-6',
    priority: 'Desejo',
    horizon: 'soon',
    item: 'Air fryer',
    value: 350,
    category: 'Casa & Eletros',
    status: 'Pesquisando / Cotando',
    targetDate: '',
    link: 'olhar ml e outros marketplaces',
    notes: '',
  },
  {
    id: 'seed-7',
    priority: 'Importante',
    horizon: 'goal',
    item: 'Memória RAM',
    value: 290,
    category: 'Pessoal & Tecnologia',
    status: 'Desejo / Ideia',
    targetDate: '',
    link: 'pt.aliexpress.com/ite...lo2bra',
    notes: '',
  },
  {
    id: 'seed-8',
    priority: 'Desejo',
    horizon: 'goal',
    item: 'Relógios',
    value: 150,
    category: 'Pessoal & Tecnologia',
    status: 'Comprado',
    targetDate: '',
    link: 'Olhar ML e Shopee',
    notes: 'Comprar 2 ou 3 relógios',
  },
  {
    id: 'seed-9',
    priority: 'Desejo',
    horizon: 'soon',
    item: 'Panela de Arroz Elétrica',
    value: 150,
    category: 'Casa & Eletros',
    status: 'Pesquisando / Cotando',
    targetDate: '',
    link: 'Olhar ML e Shopee',
    notes: '',
  },
  {
    id: 'seed-10',
    priority: 'Desejo',
    horizon: 'soon',
    item: 'Filtro de linha novo',
    value: 80,
    category: 'Casa & Eletros',
    status: 'Desejo / Ideia',
    targetDate: '',
    link: 'Olhar ML e Shopee',
    notes: '',
  },
  {
    id: 'seed-11',
    priority: 'Desejo',
    horizon: 'soon',
    item: 'Case One Blade',
    value: 65,
    category: 'Pessoal & Tecnologia',
    status: 'Desejo / Ideia',
    targetDate: '',
    link: 'Olhar ML e Shopee',
    notes: '',
  },
  {
    id: 'seed-12',
    priority: 'Desejo',
    horizon: 'now',
    item: 'Cabo de força p/ monitor AOC',
    value: 50,
    category: 'Pessoal & Tecnologia',
    status: 'Desejo / Ideia',
    targetDate: '',
    link: 'ML',
    notes: '',
  },
  {
    id: 'seed-13',
    priority: 'Desejo',
    horizon: 'now',
    item: 'T de tomada',
    value: 5,
    category: 'Casa & Eletros',
    status: 'Desejo / Ideia',
    targetDate: '',
    link: 'Em sidrolandia',
    notes: '',
  },
  {
    id: 'seed-14',
    priority: 'Importante',
    horizon: 'now',
    item: 'Tinta de cabelo',
    value: 35,
    category: '',
    status: '',
    targetDate: '',
    link: '',
    notes: '',
  },
];
