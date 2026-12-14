const { authenticate } = require('../../core/middlewares/auth');

module.exports = { authenticateAccessToken: authenticate };
