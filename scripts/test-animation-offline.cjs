/* Dependency-free behavioural smoke test. A fake DOM tests JS state, not rendered appearance. */
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const path = require("node:path");
const root = path.resolve(__dirname, "../public/anim");
let clock=0, seq=0, jobs=new Map(), reduced=false;
function schedule(fn,ms){const id=++seq;jobs.set(id,{fn,at:clock+ms});return id;}
function advance(ms){const until=clock+ms;while(true){const next=[...jobs.entries()].filter(([,v])=>v.at<=until).sort((a,b)=>a[1].at-b[1].at)[0];if(!next)break;jobs.delete(next[0]);clock=next[1].at;next[1].fn();}clock=until;}
class Element {
  constructor(){this.children=[];this.style={};this.dataset={};this.innerHTML="";this.textContent="";this.attrs={};this.listeners={};this.hidden=false;this.classList={add(){},toggle(c,on){this[c]=on;}};this.isConnected=true;this.q=new Map();}
  setAttribute(k,v){this.attrs[k]=v;}
  append(e){this.children.push(e);e.parent=this;}
  remove(){if(this.parent)this.parent.children=this.parent.children.filter(x=>x!==this);this.isConnected=false;}
  addEventListener(k,v){this.listeners[k]=v;}
  click(){this.listeners.click?.({preventDefault(){}});}
  focus(){doc.activeElement=this;}
  querySelector(s){if(!this.q.has(s))this.q.set(s,new Element());return this.q.get(s);}
  querySelectorAll(){return [];}
  getClientRects(){return [1];}
}
const ids=new Map(), doc={ currentScript:{src:"file:///demo/experience.js"},baseURI:"file:///demo/index.html",body:new Element(),activeElement:null,createElement:()=>new Element(),addEventListener(){},removeEventListener(){},getElementById(id){if(!ids.has(id))ids.set(id,new Element());return ids.get(id);},querySelectorAll(){return[];},querySelector(){return new Element();} };
const sandbox={document:doc,window:{addEventListener(){}},URL,HTMLElement:Element,matchMedia:()=>({matches:reduced}),setTimeout:schedule,clearTimeout:id=>jobs.delete(id),setInterval:()=>123,clearInterval(){},Date:{now:()=>clock},console, getComputedStyle:()=>({visibility:"visible"})};
vm.createContext(sandbox);vm.runInContext(fs.readFileSync(path.join(root,"experience.js"),"utf8"),sandbox);
const engine=sandbox.window.DoraExperience, host=new Element();let done=0;
engine.mountOpening(host,()=>done++);const stage=host.children[0];assert.equal(stage.dataset.phase,"town");advance(1900);assert.equal(stage.dataset.phase,"greeting");advance(3500);assert.equal(stage.dataset.phase,"interrupt");advance(2650);assert.equal(stage.dataset.phase,"rescue");advance(1950);assert.equal(stage.dataset.phase,"final");stage.querySelector(".dc-door").click();advance(1500);assert.equal(done,1);assert.equal(host.children.length,0);assert.equal(doc.body.style.overflow,undefined);
engine.mountOpening(host,()=>done++);host.children[0].querySelector(".dc-skip").click();assert.equal(done,2);assert.equal(host.children.length,0);
reduced=true;engine.mountOpening(host,()=>done++);assert.equal(host.children[0].dataset.phase,"final");host.children[0].querySelector(".dc-enter").click();assert.equal(done,3);reduced=false;
for(const name of Object.keys(engine.cues)){const remove=engine.mountCue(host,name);assert.equal(host.children[0].dataset.testid,"cue");assert(host.children[0].innerHTML.includes(engine.cues[name].image));assert(fs.existsSync(path.join(root,"art",engine.cues[name].image)));remove();assert.equal(host.children.length,0);}
vm.runInContext(fs.readFileSync(path.join(root,"demo.js"),"utf8"),sandbox);
doc.getElementById("opening-host").children[0].querySelector(".dc-skip").click();
for(let i=0;i<5;i++){const btn=doc.getElementById("mission-action");btn.click();assert.equal(doc.getElementById("mission-status").textContent,"IN PROGRESS");btn.click();assert.equal(doc.getElementById("mission-status").textContent,"AWAITING REVIEW");btn.click();assert.equal(doc.getElementById("mission-status").textContent,"COMPLETE");assert.equal(doc.getElementById("points").textContent,String((i+1)*30));if(i<4)doc.getElementById("next-mission").click();}
assert.equal(doc.getElementById("completed-large").textContent,"5/5");doc.getElementById("reset-demo").click();assert.equal(doc.getElementById("points").textContent,"0");assert.equal(doc.getElementById("completed-large").textContent,"0/5");
console.log("PASS: timeline phases, door, skip, reduced motion, all 19 cue assets, five mission transitions, awards, reset.");

// Exercise the music policy with a fake browser Audio element.
(async () => {
  const tracks = [];
  let block = true;
  class FakeAudio {
    constructor(src) { this.src = src; this.paused = true; this.currentTime = 0; this.listeners = {}; tracks.push(this); }
    play() { if (block) return Promise.reject(Object.assign(new Error("autoplay denied"), { name: "NotAllowedError" })); this.paused = false; return Promise.resolve(); }
    pause() { this.paused = true; }
    load() {}
    removeAttribute(name) { delete this[name]; }
    addEventListener(name, fn) { this.listeners[name] = fn; }
  }
  // Capture listeners and storage to emulate a trusted first interaction and preference across mounts.
  const listeners = new Map(), storage = new Map();
  doc.addEventListener = (type, fn) => { if (!listeners.has(type)) listeners.set(type, new Set()); listeners.get(type).add(fn); };
  doc.removeEventListener = (type, fn) => listeners.get(type)?.delete(fn);
  sandbox.localStorage = { getItem: k => storage.get(k) ?? null, setItem: (k,v) => storage.set(k,v) };
  const gesture = () => { for (const fn of [...(listeners.get("click") ?? [])]) fn({target:new Element()}); };
  sandbox.Audio = FakeAudio;
  vm.runInContext(fs.readFileSync(path.join(root,"experience.js"),"utf8"),sandbox);
  const fresh = sandbox.window.DoraExperience, h = new Element();
  const flush = async () => { for (let i = 0; i < 5; i++) await Promise.resolve(); };
  let ended = 0;
  fresh.mountOpening(h, () => ended++);
  const stage = h.children[0], button = stage.querySelector(".dc-sound"), song = tracks.at(-1);
  await flush();
  assert.equal(button.attrs["aria-pressed"],"false");
  assert.equal(song.paused,true);
  assert(song.src.endsWith("intro-theme.mp3"));
  const hint = stage.querySelector(".dc-sound-hint");
  assert.equal(hint.classList["dc-show"],true); // blocked autoplay shows the tap prompt
  block = false;
  gesture();
  await flush();
  assert.equal(button.attrs["aria-pressed"],"true");
  assert.equal(hint.classList["dc-show"],false); // the tap started the music, so the prompt fades out
  assert.equal(song.paused,false);
  button.click();
  assert.equal(song.paused,true);
  button.click();
  await flush();
  advance(10000);
  stage.querySelector(".dc-door").click();
  advance(600);
  assert(song.volume < .45 && song.volume > 0);
  advance(900);
  assert.equal(ended,1);
  assert.equal(song.paused,true);
  assert.equal(song.currentTime,0);
  assert.equal(h.children.length,0);
  fresh.mountOpening(h, () => ended++);
  await flush();
  const replay = tracks.at(-1);
  assert.equal(replay.paused,false);
  h.children[0].querySelector(".dc-skip").click();
  assert.equal(replay.paused,true);
  assert.equal(ended,2);
  fresh.mountOpening(h, () => ended++);
  await flush();
  h.children[0].querySelector(".dc-sound").click();
  h.children[0].querySelector(".dc-skip").click();
  fresh.mountOpening(h, () => ended++);
  await flush();
  assert.equal(tracks.at(-1).paused,true);
  h.children[0].querySelector(".dc-skip").click();
  // Muting the opening should also silence the logged-in track.
  const bg = new Element();
  const removeBG = fresh.mountBackground(bg);
  const bgSong = tracks.at(-1), bgButton = bg.children[0];
  assert(bgSong.src.includes("chill.mp3"));
  assert.equal(bgSong.loop,true);
  await flush(); gesture(); await flush();
  assert.equal(bgSong.paused,true);
  bgButton.click(); await flush(); advance(750);
  assert.equal(bgSong.paused,false);
  assert.equal(bgSong.volume,.32);
  assert.equal(bgButton.attrs["aria-pressed"],"true");
  removeBG(); assert(bgSong.paused); assert.equal(bg.children.length,0);
  assert.equal([...listeners.values()].reduce((n,s)=>n+s.size,0),0);
  // On a fresh preference the dashboard attempts autoplay, and retries a blocked play on click.
  block=true;
  const removeBlocked=fresh.mountBackground(bg);
  await flush(); const blockedSong=tracks.at(-1);
  assert(blockedSong.paused);
  block=false; gesture(); await flush(); advance(750);
  assert(!blockedSong.paused); assert.equal(blockedSong.volume,.32);
  removeBlocked();
  console.log("PASS: autoplay fallback on first interaction, tap prompt, manual play/mute, intro fade, skip cleanup, replay and shared preference; looping background and fade-in.");
})().catch(error => { console.error(error); process.exitCode = 1; });
