
import 'dotenv/config';
import path from 'node:path';
import fs from 'node:fs';
import express from 'express';
import type { ViteDevServer } from 'vite';
import { invitationBasePath } from './src/server/basePath.ts';

/* =====================================================
   STARVNT INVITE & EVENTVERSE AI
   Cross-Platform Server Configuration
===================================================== */

// Set database URL before importing Prisma modules
if (!process.env.DATABASE_URL?.trim()) {
  throw new Error('DATABASE_URL must point to MongoDB Atlas or a local MongoDB replica set.');
}

process.env.NODE_ENV =
  process.env.NODE_ENV || 'development';

/* ================= SERVER START ================= */

async function startServer() {
  const PORT = Number(process.env.PORT || 3000);
  const HOST = process.env.HOST || '0.0.0.0';
  const isProd = process.env.NODE_ENV === 'production';

  // Validate port
  if (!Number.isInteger(PORT) || PORT < 1 || PORT > 65535) {
    throw new Error('Invalid PORT configuration.');
  }

  console.log('========================================');
  console.log(' STARVNT INVITE & EVENTVERSE AI');
  console.log('========================================');
  console.log(`Environment: ${process.env.NODE_ENV}`);
  console.log(`Port: ${PORT}`);
  console.log('Initializing database...');

  /* ================= DATABASE ================= */

  // Dynamic imports ensure environment variables
  // are configured before Prisma initialization.
  const { prisma } = await import('./src/server/db.ts');

  let vite: ViteDevServer | undefined;

  try {
    const { ensureDatabaseReady } = await import(
      './src/server/dbBootstrap.ts'
    );

    const { createApp } = await import(
      './src/server/app.ts'
    );

    await ensureDatabaseReady();

    console.log('[SUCCESS] Database initialized');

    /* ================= EXPRESS ================= */

    const app = createApp();

    app.disable('x-powered-by');

    /* ================= DEVELOPMENT ================= */

    if (!isProd) {
      console.log('Initializing Vite development server...');

      const { createServer: createViteServer } =
        await import('vite');

      vite = await createViteServer({
        server: {
          middlewareMode: true,

          // Preserve compatibility with proxied previews
          hmr: false,
        },
        appType: 'spa',
      });

      app.use(vite.middlewares);

      console.log('[SUCCESS] Vite middleware connected');
    }

    /* ================= PRODUCTION ================= */

    else {
      const distDir = path.resolve(process.cwd(), 'dist');
      const indexFile = path.join(distDir, 'index.html');

      if (!fs.existsSync(indexFile)) {
        throw new Error(
          'Production build not found. Run npm run build first.'
        );
      }

      app.use(express.static(distDir, {
        setHeaders(res, file) {
          const immutable = /-[A-Za-z0-9_-]{8,}\.[a-z0-9]+$/i.test(file);
          res.setHeader('Cache-Control', immutable ? 'public, max-age=31536000, immutable' : 'public, max-age=86400');
        },
      }));

      // RegExp fallback supports Express 4 and Express 5.
      app.get(/.*/, (req, res, next) => {
        // Do not return HTML for missing API endpoints.
        if (
          req.path === '/api' ||
          req.path.startsWith('/api/')
        ) {
          return next();
        }

        // Do not return HTML for missing static assets.
        if (path.extname(req.path)) {
          return next();
        }

        return res.sendFile(indexFile);
      });

      console.log('[SUCCESS] Production build loaded');
    }

    /* ================= 404 HANDLER ================= */

    app.use((req, res) => {
      res.status(404).json({
        success: false,
        message: 'Route not found',
        path: req.originalUrl,
      });
    });

    /* ================= ERROR HANDLER ================= */

    app.use(
      (
        err: unknown,
        _req: express.Request,
        res: express.Response,
        next: express.NextFunction
      ) => {
        console.error('[SERVER ERROR]', err);

        if (res.headersSent) {
          return next(err);
        }

        return res.status(500).json({
          success: false,
          message: isProd
            ? 'Internal server error'
            : err instanceof Error
              ? err.message
              : 'Unknown server error',
        });
      }
    );

    /* ================= START HTTP SERVER ================= */

    const root = express();
    root.enable('strict routing');
    const basePath = invitationBasePath();
    if (basePath) root.get(basePath, (_req, res) => res.redirect(308, `${basePath}/`));
    root.use(basePath || '/', app);
    const server = root.listen(PORT, HOST);

    await new Promise<void>((resolve, reject) => {
      server.once('listening', resolve);
      server.once('error', reject);
    });

    console.log('');
    console.log('========================================');
    console.log(' [SUCCESS] STARVNT SERVER IS ONLINE');
    console.log('========================================');
    console.log(`Local URL : http://localhost:${PORT}`);
    console.log(`Bind Host : ${HOST}`);
    console.log(`Mode      : ${process.env.NODE_ENV}`);
    console.log('========================================');
    console.log('');

    /* ================= GRACEFUL SHUTDOWN ================= */

    let isShuttingDown = false;

    const shutdown = async (signal: string) => {
      if (isShuttingDown) return;

      isShuttingDown = true;

      console.log(`\n[SHUTDOWN] Received ${signal}`);

      const forceShutdown = setTimeout(() => {
        console.error('[ERROR] Shutdown timeout');
        process.exit(1);
      }, 10000);

      forceShutdown.unref();

      try {
        await new Promise<void>((resolve, reject) => {
          server.close((error) => {
            if (error) {
              reject(error);
            } else {
              resolve();
            }
          });

          server.closeIdleConnections?.();
        });

        if (vite) {
          await vite.close();
        }

        await prisma.$disconnect();

        clearTimeout(forceShutdown);

        console.log('[SUCCESS] Server stopped safely');

        process.exit(0);
      } catch (error) {
        console.error('[SHUTDOWN ERROR]', error);
        process.exit(1);
      }
    };

    process.on('SIGINT', () => {
      void shutdown('SIGINT');
    });

    process.on('SIGTERM', () => {
      void shutdown('SIGTERM');
    });

    server.on('error', (error) => {
      console.error('[HTTP SERVER ERROR]', error);
      void shutdown('HTTP_SERVER_ERROR');
    });
  } catch (error) {
    await Promise.allSettled([
      prisma.$disconnect(),
      ...(vite ? [vite.close()] : []),
    ]);

    throw error;
  }
}

/* ================= GLOBAL STARTUP ERROR ================= */

startServer().catch((error) => {
  console.error('');
  console.error('========================================');
  console.error(' [FAILED] STARVNT SERVER STARTUP');
  console.error('========================================');

  if (
    error instanceof Error &&
    'code' in error &&
    error.code === 'EADDRINUSE'
  ) {
    console.error('Port is already in use.');
    console.error('Stop the previous server or change PORT.');
  } else {
    console.error(error);
  }

  process.exit(1);
});
