const { AppError } = require('../services/validation');

//  requireRole('librarian') lets only librarians through
//  Errors 401 means not logged in and 403 means logged in but the wrong user type
function requireRole(role) {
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

module.exports = requireRole;