const express = require('express');
const helmet = require('helmet');
const cors = require('cors');
const morgan = require('morgan');
const cookieParser = require('cookie-parser');
const fs = require('node:fs');
const config = require('./core/config');
const { loadModules } = require('./core/loader');
const AppError = require('./core/utils/AppError');
const errorHandler = require('./core/middlewares/errorHandler');

const app = express();

fs.mkdirSync(config.uploadDir, { recursive: true });
app.use(helmet({
  crossOriginResourcePolicy: { policy: 'cross-origin' },
}));
app.use(cors({ origin: config.corsOrigin, credentials: true }));
app.use(express.json({ limit: '2mb' }));
app.use(express.urlencoded({ extended: true }));
app.use(morgan(config.nodeEnv === 'production' ? 'combined' : 'dev'));
app.use(cookieParser());
app.use('/uploads', express.static(config.uploadDir));

if (config.nodeEnv !== 'production') {
  const swaggerUi = require('swagger-ui-express');
  const openapi = require('./openapi');
  app.get('/api-docs.json', (_req, res) => res.json(openapi));
  app.use(
    '/api-docs',
    swaggerUi.serve,
    swaggerUi.setup(openapi, {
      customSiteTitle: 'Student Management API',
      swaggerOptions: { persistAuthorization: false, displayRequestDuration: true },
    }),
  );
}

app.get('/api/health', (_req, res) => res.json({ success: true }));

async function initializeApp() {
  await loadModules(app);
  app.use((_req, _res, next) => {
    next(new AppError('NOT_FOUND', 'Không tìm thấy tài nguyên', 404));
  });
  app.use(errorHandler);
}

app.initialize = initializeApp;

module.exports = app;
