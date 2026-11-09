// A local time before 1970: localtime_r takes a negative time_t (Date.UTC(1900, 0, 1)).
const d = new Date(1900, 0, 1);
console.log(d.getTime() < 0, Number.isFinite(d.getTime()));
const z = new Date(1900, 5, 15, 12, 0, 0);
console.log(z.getTime() < 0, z.getFullYear(), z.getMonth(), z.getDate(), z.getHours(), z.getMinutes());
