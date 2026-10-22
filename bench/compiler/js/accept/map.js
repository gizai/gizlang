const m=new Map(); for(let i=0;i<200000;i++){m.set("k"+i,i);} let ms=0; for(let i=0;i<200000;i++){ms+=m.get("k"+i);} console.log(ms);
