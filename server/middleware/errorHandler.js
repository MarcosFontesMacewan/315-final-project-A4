export function errorHandler(error, req, res, next) {
    if (res.headersSent) return next(error);
  
    let status = Number.isInteger(error.status) ? error.status : 500;
    let message = error.message || 'Server error.';
    let fields = error.fields;
  
    if (error.code === '23505') {
        status = 400;
        message = 'That value already exists.';
    }
    
    else if (error.code === '23503') {
        status = 400;
        message = 'Other records still use this value.';
    }
    
    else if (error.code === '23514' || error.code === '22P02' || error.code === '22007') {
        status = 400;
        message = 'The submitted value is invalid.';
    }
  
    if (status >= 500) {
        console.error(error);
        message = 'Server error.';
        fields = undefined;
    }
  
    const body = { error: message };
    if (fields && Object.keys(fields).length) {
        body.fields = fields;
    }
    return res.status(status).json(body);
}