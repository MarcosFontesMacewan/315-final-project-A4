//  Turns any thrown error into JSON: { error, fields } and database errors 
//  (like a duplicate value) become a 400 with a clear message
function errorHandler(error, req, res, next) {
    if (res.headersSent) return next(error);
  
    let status = Number.isInteger(error.status) ? error.status : 500;
    let message = error.message || 'Server error.';
    let fields = error.fields;
  
    // 23505 = unique clash (the same email or ISBN twice)
    if (error.code === '23505') {
        status = 400;
        message = 'That value already exists.';
    }
    
    // 23503 = foreign key clash (other rows still point at this one)
    else if (error.code === '23503') {
        status = 400;
        message = 'Other records still use this value.';
    }
    
    // 23514 = CHECK failed, 22P02 = wrong value type, 22007 = bad date text
    else if (error.code === '23514' || error.code === '22P02' || error.code === '22007') {
        status = 400;
        message = 'The submitted value is invalid.';
    }
  
    // If it is server errors, then log the real error, but send a short message and never a database text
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

module.exports = errorHandler;