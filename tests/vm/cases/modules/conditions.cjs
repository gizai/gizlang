// A require takes a package's "default" target though "import" comes first in its exports.
exports.kinds = [typeof require('dual'), require('dual')(), require('fallback')()].join(' ');
