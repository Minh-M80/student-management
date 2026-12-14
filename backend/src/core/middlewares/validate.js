const { ZodError } = require('zod');

function validate(schemas = {}) {
  return async function validateRequest(req, res, next) {
    try {
      const validated = {};
      for (const part of ['body', 'query', 'params']) {
        if (schemas[part]) {
          validated[part] = await schemas[part].parseAsync(req[part]);
        }
      }
      req.validated = validated;
      return next();
    } catch (error) {
      if (error instanceof ZodError) return next(error);
      return next(error);
    }
  };
}

module.exports = { validate };
