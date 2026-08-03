const express = require('express');
const cors = require('cors');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const { v4: uuidv4 } = require('uuid');

const app = express();
const PORT = process.env.PORT || 3001;

// CORS - aceita origens do Netlify e localhost
const allowedOrigins = [
  'https://imaginative-dodol-111ed3.netlify.app',
  'https://magenta-tartufo-74bbce.netlify.app',
  'http://localhost:5173'
];

app.use(cors({
  origin: function (origin, callback) {
    if (!origin || allowedOrigins.includes(origin)) {
      callback(null, true);
    } else {
      callback(new Error('Not allowed by CORS'));
    }
  }
}));
app.use(express.json());

// Cria pastas se não existirem
const uploadsDir = path.join(__dirname, 'uploads');
const buildsDir = path.join(__dirname, 'builds');
if (!fs.existsSync(uploadsDir)) fs.mkdirSync(uploadsDir, { recursive: true });
if (!fs.existsSync(buildsDir)) fs.mkdirSync(buildsDir, { recursive: true });

// Servir arquivos estáticos
app.use('/uploads', express.static(uploadsDir));
app.use('/builds', express.static(buildsDir));

// Configuração do Multer
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, uploadsDir);
  },
  filename: (req, file, cb) => {
    const unique = Date.now() + '-' + Math.round(Math.random() * 1e9);
    cb(null, unique + '-' + file.originalname);
  }
});

const upload = multer({
  storage,
  limits: { fileSize: 500 * 1024 * 1024 } // 500MB limite
});

// ======== ROTAS ========

// Health check
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', time: new Date().toISOString() });
});

// Upload de logo (1 arquivo)
app.post('/api/upload/logo', upload.single('logo'), (req, res) => {
  if (!req.file) {
    return res.status(400).json({ error: 'Nenhum arquivo enviado' });
  }
  const url = `${req.protocol}://${req.get('host')}/uploads/${req.file.filename}`;
  res.json({ url, filename: req.file.filename });
});

// Upload de arquivos extras (múltiplos, até 20)
app.post('/api/upload/files', upload.array('files', 20), (req, res) => {
  if (!req.files || req.files.length === 0) {
    return res.status(400).json({ error: 'Nenhum arquivo enviado' });
  }
  const urls = req.files.map(f => ({
    url: `${req.protocol}://${req.get('host')}/uploads/${f.filename}`,
    filename: f.filename,
    originalname: f.originalname
  }));
  res.json({ urls });
});

// Armazena builds em memória
const builds = {};

// Iniciar build
app.post('/api/build', (req, res) => {
  const { appName, packageName, logoUrl, extraFiles } = req.body;

  if (!appName || !packageName) {
    return res.status(400).json({ error: 'Nome do app e package name são obrigatórios' });
  }

  const buildId = uuidv4();

  builds[buildId] = {
    id: buildId,
    appName,
    packageName,
    logoUrl,
    extraFiles,
    status: 'preparing',
    progress: 0,
    createdAt: Date.now()
  };

  // Simula o progresso do build
  simulateBuild(buildId, req);

  res.json({ buildId, status: 'preparing' });
});

// Status do build
app.get('/api/build/:id/status', (req, res) => {
  const build = builds[req.params.id];
  if (!build) {
    return res.status(404).json({ error: 'Build não encontrado' });
  }

  res.json({
    id: build.id,
    status: build.status,
    progress: build.progress,
    downloadUrl: build.downloadUrl || null,
    appName: build.appName
  });
});

// Simulação do processo de build
function simulateBuild(buildId, req) {
  const steps = [
    { status: 'preparing', progress: 10, delay: 1200 },
    { status: 'validating', progress: 25, delay: 1500 },
    { status: 'compiling', progress: 50, delay: 2500 },
    { status: 'packaging', progress: 75, delay: 2000 },
    { status: 'signing', progress: 90, delay: 1500 },
    { status: 'completed', progress: 100, delay: 1000 }
  ];

  let i = 0;

  function next() {
    if (i >= steps.length) return;
    const step = steps[i];

    setTimeout(() => {
      const build = builds[buildId];
      if (!build) return;

      build.status = step.status;
      build.progress = step.progress;

      if (step.status === 'completed') {
        // Cria um arquivo APK mock (zip com conteúdo básico)
        const safeName = (build.appName || 'app').replace(/[^a-zA-Z0-9]/g, '_');
        const apkName = `${safeName}_${buildId.slice(0, 8)}.apk`;
        const apkPath = path.join(buildsDir, apkName);

        // Cria um arquivo binário simples simulando APK
        const mockContent = Buffer.from(
          `PK\x03\x04` + // ZIP magic number
          `APK MOCK - ${build.appName}\n` +
          `Package: ${build.packageName}\n` +
          `Logo: ${build.logoUrl || 'none'}\n` +
          `Files: ${JSON.stringify(build.extraFiles || [])}\n` +
          `Built at: ${new Date().toISOString()}\n`
        );

        fs.writeFileSync(apkPath, mockContent);

        const host = req ? `${req.protocol}://${req.get('host')}` : '';
        build.downloadUrl = `${host}/builds/${apkName}`;
      }

      i++;
      next();
    }, step.delay);
  }

  next();
}

// Rota raiz
app.get('/', (req, res) => {
  res.json({
    message: 'APK Builder API está rodando!',
    endpoints: [
      'POST /api/upload/logo',
      'POST /api/upload/files',
      'POST /api/build',
      'GET  /api/build/:id/status',
      'GET  /api/health'
    ]
  });
});

// Tratamento de erros
app.use((err, req, res, next) => {
  console.error(err.stack);
  res.status(500).json({ error: 'Erro interno do servidor' });
});

app.listen(PORT, () => {
  console.log(`🚀 APK Builder API rodando na porta ${PORT}`);
  console.log(`📁 Uploads: ${uploadsDir}`);
  console.log(`📦 Builds: ${buildsDir}`);
});
