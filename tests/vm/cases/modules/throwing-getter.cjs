Object.defineProperty(module, 'exports', {
    get() { throw new RangeError('export getter'); }
});
