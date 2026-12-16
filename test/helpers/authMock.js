function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user || !roles.includes(req.user.vaiTro)) {
      return res.status(403).json({ success: false, message: 'Bạn không có quyền thực hiện chức năng này.' });
    }
    next();
  };
}

function requireApprovedOrg(req, res, next) {
  if (req.user?.toChuc?.trangThai !== 'active' || (req.user.vaiTro === 'giangvien' && req.user.membership?.trangThai !== 'approved')) {
    return res.status(403).json({ success: false, code: 'ORG_APPROVAL_REQUIRED' });
  }
  req.toChucId = req.user.toChuc.toChucId;
  next();
}

module.exports = {
  requireRole,
  requireApprovedOrg,
  requireAuth: (_req, _res, next) => next(),
  getUserWithOrg: jest.fn(async (accountId) => ({ accountId, toChuc: { toChucId: 1 } })),
  revokeUserSessions: jest.fn(async () => {}),
  hashPassword: jest.fn((password) => ({ encoded: `test-hash:${password}` })),
  verifyPassword: jest.fn()
};
