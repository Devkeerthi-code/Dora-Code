/* Local demonstration state only. No requests, storage, or production mutations. */
(() => {
  "use strict";
  const $ = id => document.getElementById(id), engine = window.DoraExperience;
  const missions = [
    ["The 4D Pocket Blueprint","Sketch an idea, then turn it into an AI-assisted prototype.","Blueprint"],
    ["The AI Invention Machine","Explore a creative prompt and build a small working invention.","AI machine"],
    ["The Anywhere Door Makeover","Design a delightful interface for your idea.","Door makeover"],
    ["The Mini-Dora Army","Work with AI agents to break a challenge into smaller steps.","Mini-Dora"],
    ["The Time Machine Launch","Prepare your prototype and demonstrate what you've built.","Launch"]
  ];
  let index = 0, state = "ready", points = 0, completed = 0, end = 0, timer = 0, openingCleanup, bgCleanup, cueCleanup, cueTimer, waiting = [];
  const clearCues = () => { clearTimeout(cueTimer); cueCleanup?.(); cueCleanup = undefined; waiting = []; };
  function playCue(name, replace = true) {
    if (replace) clearCues();
    if (cueCleanup) { waiting.push(name); return; }
    cueCleanup = engine.mountCue($("cue-host"), name);
    cueTimer = setTimeout(() => { cueCleanup?.(); cueCleanup = undefined; const next = waiting.shift(); if (next) playCue(next, false); }, 4200);
  }
  function openIntro() {
    openingCleanup?.(); bgCleanup?.(); bgCleanup = undefined; clearCues();
    openingCleanup = engine.mountOpening($("opening-host"), () => { openingCleanup = undefined; bgCleanup = engine.mountBackground($("opening-host")); playCue("welcome"); playCue("guide", false); });
  }
  function render() {
    $("points").textContent = $("points-large").textContent = String(points);
    $("completed-large").textContent = completed + "/5";
    $("mission-progress").textContent = completed + " / 5 COMPLETE";
    $("progress-fill").style.width = (completed * 20) + "%";
    $("mission-num").textContent = "MISSION " + String(index+1).padStart(2,"0");
    $("mission-title").textContent = missions[index][0]; $("mission-description").textContent = missions[index][1];
    $("mission-status").textContent = {ready:"READY",active:"IN PROGRESS",submitted:"AWAITING REVIEW",graded:"COMPLETE"}[state];
    const action = $("mission-action");
    action.textContent = {ready:"START MISSION →",active:"SUBMIT MISSION →",submitted:"SIMULATE APPROVAL →",graded:"MISSION COMPLETE ✓"}[state];
    action.disabled = state === "graded"; $("next-mission").hidden = state !== "graded" || index===4;
    const pose = state==="graded" ? "heart.png" : state==="submitted" ? "waving.png" : "dorami.png";
    $("mission-cast").src = window.DORA_INLINE_ASSETS?.[pose] || "art/" + pose;
    $("journey").innerHTML = missions.map((m,i)=>'<li class="'+(i<completed?'done':i===index?'active':'')+'"><span>'+(i<completed?'✓':String(i+1).padStart(2,"0"))+'</span>'+m[2]+'</li>').join("");
    const me = Math.min(999, points);
    $("ranking-list").innerHTML = [["Demo inventor A",140],["You (demo)",me],["Demo inventor B",90],["Demo inventor C",45]].sort((a,b)=>b[1]-a[1]).map((r,i)=>'<li class="ranking-row '+(r[0]==="You (demo)"?"me":"")+'"><b>#'+(i+1)+'</b><span>'+r[0]+'</span><strong>'+r[1]+' pts</strong></li>').join("");
  }
  function tick() {
    const seconds = state==="active" ? Math.max(0, Math.ceil((end-Date.now())/1000)) : 900;
    if (state==="active") $("mission-timer").textContent=String(Math.floor(seconds/60)).padStart(2,"0")+":"+String(seconds%60).padStart(2,"0");
    else $("mission-timer").textContent = state==="ready"?"15:00":state==="submitted"?"SUBMITTED":"APPROVED";
    if (state==="active" && seconds===0) { $("activity").textContent="Demo timer ended. Your sample submission is still available."; }
  }
  $("mission-action").addEventListener("click",()=>{
    if(state==="ready"){state="active";end=Date.now()+900000;playCue("start");$("activity").textContent="Mission started. The sample timer is running.";}
    else if(state==="active"){state="submitted";playCue("submitted");$("activity").textContent="Submission received. Approve it to preview the reward.";}
    else if(state==="submitted"){state="graded";completed++;points+=30;playCue("approved");playCue("reward",false);$("activity").textContent="Mission approved! +30 sample Doracakes.";if(completed===5)playCue("finale",false);}
    render();tick();
  });
  $("next-mission").addEventListener("click",()=>{if(state!=="graded"||index>=4)return;index++;state="ready";render();tick();playCue("mission");$("activity").textContent="Your next mission is now available.";});
  $("reset-demo").addEventListener("click",()=>{index=0;state="ready";points=completed=0;clearCues();render();tick();$("activity").textContent="Demo progress reset.";});
  $("replay").addEventListener("click",openIntro);
  document.querySelectorAll("[data-cue]").forEach(b=>b.addEventListener("click",()=>playCue(b.dataset.cue)));
  document.querySelectorAll("[data-tab]").forEach(b=>b.addEventListener("click",()=>{document.querySelectorAll("[data-tab]").forEach(x=>x.classList.toggle("selected",x===b));document.querySelectorAll(".tab-pane").forEach(x=>x.hidden=x.id!==b.dataset.tab+"-pane");}));
  document.querySelector(".demo-brand").addEventListener("click",e=>{e.preventDefault();document.querySelector('[data-tab="home"]').click();});
  render();tick();timer=setInterval(tick,500);
  window.addEventListener("pagehide",()=>{clearInterval(timer);clearCues();openingCleanup?.();bgCleanup?.();},{once:true});
  openIntro();
})();
