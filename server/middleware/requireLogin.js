const { AppError } = require('../services/validation');

export function requireLogin(req, res, next) {
    if (!req.session || !req.session.user) {
        return next(new AppError(401, 'Please log in.'));
    }
    return next();
}