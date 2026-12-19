// Для пересоздания записей: npm install --no-save @echogarden/espeak-ng-emscripten lamejs
import fs from 'node:fs';
import vm from 'node:vm';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import init from '@echogarden/espeak-ng-emscripten';
const require = createRequire(import.meta.url);
const m=await init(), voice=new m.eSpeakNGWorker();
voice.set_voice('cmn');
voice.set_rate(160);
const lame=vm.runInNewContext(fs.readFileSync(require.resolve('lamejs/lame.min.js'),'utf8')+';lamejs');
const dir=fileURLToPath(new URL('../', import.meta.url)), data=JSON.parse(fs.readFileSync(dir+'data/hsk1.json'));
const clips=new Map();
function add(text,spoken=text){
 const key=text.replace(/[^\u3400-\u9FFF\u3000-\u303F\uFF01-\uFF65]/g,'');
 if(key&&!clips.has(key)) clips.set(key,spoken);
}
function numbered(py){
 return py.toLowerCase().split(/\s+/).map(s=>{
 let tone=5;
 const syllable=s.normalize('NFD').replace(/[\u0304\u0301\u030c\u0300]/g,c=>{tone='̄́̌̀'.indexOf(c)+1;return '';}).normalize('NFC');
 return syllable+tone;
 }).join(' ');
}
for(const w of data.words){add(w.zh,Array.from(w.zh).length===1?numbered(w.py):w.zh);add(w.ex.zh);}
for(const sec of data.sections)for(const l of sec.lessons)for(const s of l.sentences)add(s.toks.map(t=>t[0]).join('')+s.end);
const refs=vm.runInNewContext(fs.readFileSync(dir+'src/refdata.js','utf8')+';({TONE_INFO,GRAMMAR})');
for(const t of Object.values(refs.TONE_INFO))add(t.ex.zh,numbered(t.ex.py));
for(const g of refs.GRAMMAR)for(const ex of g.ex)add(ex[0]);
add('你好！欢迎学习中文。');
const out={};
for(const [key,input] of clips){
 const enc=new lame.Mp3Encoder(1,voice.get_samplerate(),48), chunks=[];
 let peak=0;
 voice.synthesize(input,samples=>{
 for(const x of samples)peak=Math.max(peak,Math.abs(x));
 if(samples.length)chunks.push(Buffer.from(enc.encodeBuffer(samples)));
 return false;
 });
 if(peak<100)throw Error('Empty sound: '+key);
 chunks.push(Buffer.from(enc.flush()));
 out[key]=Buffer.concat(chunks).toString('base64');
}
fs.writeFileSync(dir+'data/audio-clips.json',JSON.stringify(out));
console.log('Audio clips:',clips.size);
