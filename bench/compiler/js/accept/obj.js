let pts=[]; for(let i=0;i<1000000;i++){pts.push({x:i,y:i*2});} let sum=0; for(const p of pts){sum+=p.x+p.y;} console.log(sum);
