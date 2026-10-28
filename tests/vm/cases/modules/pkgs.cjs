const lib1 = require('lib1');
exports.report = {
    name: lib1.name, twice: lib1.util.twice(4), imported: lib1.imported, feature: require('lib1/features/a'), scoped: require('@scope/pkg'),
    blocked: (() => { try { require('lib1/src/util.js'); return 'loaded'; } catch (e) { return e.code; } })(),
};
