const { AppError } = require('../services/validation');

export function requireRole(role) {
    return (req, res, next) => {
        if (!req.session?.user){
            return next(new AppError(401, 'Please log in.'));
        }

        if (req.session.user.role !== role) {
            return next(new AppError(403, 'Not allowed.'));
        }
        
        return next();
    };
}