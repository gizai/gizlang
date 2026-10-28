exports.name = 'a';
exports.b = require('./b.cjs').name;
exports.sawA = require('./b.cjs').aSeen;
exports.dirOk = __dirname.endsWith('/modules');
exports.parentOk = module.parent.filename.endsWith('/modules.js');
exports.pathsOk = module.paths[0] === __dirname + '/node_modules' && module.paths.at(-1) === '/node_modules';
