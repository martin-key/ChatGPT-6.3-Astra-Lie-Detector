// The same static application runs in development and production. No API proxy.
export default {
  server: {host:'localhost',cors:false},
  preview: {host:'localhost',cors:false},
  build: {outDir:'dist',rolldownOptions:{input:['index.html','terms.html','terms-en.html']}}
}
