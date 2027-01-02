#!/usr/bin/env node
// 用编辑器导出的设定包生成可直接部署的独立站点：node tools/export-game.js 设定包.json 输出目录
const fs=require('fs'),path=require('path'),cp=require('child_process');
const [pack,out]=process.argv.slice(2),root=path.join(__dirname,'..');
if(!pack||!out){console.error('用法：node tools/export-game.js 设定包.json 输出目录');process.exit(1)}
const dest=path.resolve(out);
if(dest===root||dest.startsWith(root+path.sep)){console.error('输出目录不能在项目内部');process.exit(1)}
if(fs.existsSync(dest)){console.error('输出目录已存在，请换一个');process.exit(1)}
const game=JSON.parse(fs.readFileSync(pack,'utf8'));
fs.cpSync(root,dest,{recursive:true,filter:s=>path.basename(s)!=='.git'});
fs.writeFileSync(path.join(dest,'game.json'),JSON.stringify(game));
cp.execFileSync('node',[path.join(dest,'tools/gen-precache.js')],{cwd:dest,stdio:'inherit'});
console.log('已生成：'+dest);
