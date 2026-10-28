exports.name = 'a';
exports.b = require('./b.cjs').name;
exports.sawA = require('./b.cjs').aSeen;
exports.dirOk = __dirname.endsWith('/modules');
exports.parentOk = module.parent.filename.endsWith('/modules.js');
