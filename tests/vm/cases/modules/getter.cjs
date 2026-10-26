let reads = 0;
Object.defineProperty(module, 'exports', {
    get() { return { read: ++reads, receiver: this === module }; }
});
