// An ES module has no require of its own: a top-level declaration takes the name (prettier's createRequire).
const require = (id) => `own ${id}`;
export default require('x');
