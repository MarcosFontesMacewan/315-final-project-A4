const { AppError } = require('../services/validation');

//  Let the request through only when someone is logged in
function requireLogin(req, res, next) {
    if (!req.session || !req.session.user) {
        return next(new AppError(401, 'Please log in.'));
    }
    return next();
}

module.exports = requireLogin;