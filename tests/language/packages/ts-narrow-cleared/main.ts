// A narrowed optional field is checked when it is read: a method that clears it between the test and the read makes
// the read fail (R004). Node prints `undefined` here.
class Box {
    f: number | undefined = undefined;
    clear(): void { this.f = undefined; }
}
const b = new Box();
b.f = 2;
if (b.f !== undefined) {
    console.log(b.f.toFixed(1));
    b.clear();
    console.log(b.f.toFixed(1));
}
