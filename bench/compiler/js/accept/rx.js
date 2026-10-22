const re=/^(-?(?:\d+)?\.?\d+) *(milliseconds?|msecs?|ms|seconds?|secs?|s|minutes?|mins?|m|hours?|hrs?|h|days?|d|weeks?|w|years?|yrs?|y)?$/i;
const texts=["123","1.5h","-3s","10 minutes","7D","2 days","0.5y","42ms","3 weeks","8 HRS"];
let sum=0; for(let i=0;i<200000;i++){const m=re.exec(texts[i%10]); if(m){sum+=parseFloat(m[1])+(m[2]?m[2].length:0);}} console.log(sum);
