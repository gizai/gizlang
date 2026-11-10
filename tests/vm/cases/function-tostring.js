// A page detects native classes by /\bclass\b/.test(class{}.toString()) (Polymer, youtube.com's elements).
console.log(/\bclass\b/.test(class{}.toString()), /\bclass\b/.test(class Named{}.toString()));
console.log(/\bclass\b/.test(function f(){}.toString()), typeof class{}.toString());
