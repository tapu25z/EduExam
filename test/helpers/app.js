const express = require('express');

function createTestApp(router, { role = 'giangvien', accountId = 1, path = '/api' } = {}) {
  const app = express();
  app.use(express.json());
  app.use((req, _res, next) => {
    const requestRole = req.header('x-test-role') || role;
    const requestAccountId = Number(req.header('x-test-account') || accountId);
    req.user = {
      accountId: requestAccountId,
      vaiTro: requestRole,
      trangThai: 'active',
      toChuc: { toChucId: 1, trangThai: 'active' },
      membership: { toChucId: 1, trangThai: 'approved' }
    };
    req.toChucId = 1;
    next();
  });
  app.use(path, router);
  app.use((err, _req, res, _next) => res.status(500).json({ success: false, message: err.message }));
  return app;
}

module.exports = { createTestApp };
