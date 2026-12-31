"use strict";
const dayNames=["Monday","Tuesday","Wednesday","Thursday","Friday"];
const periodNames=["09:00–10:00","10:00–11:00","11:00–12:00","13:00–14:00","14:00–15:00","15:00–16:00"];
const titles={overview:"Overview",teachers:"Teachers",rooms:"Rooms & labs",sections:"Sections",subjects:"Subjects",availability:"Availability",timetable:"Timetable"};
const blank=()=>({teachers:[],rooms:[],sections:[],subjects:[],blocks:[]});
let model=blank(), schedule=null, tab="overview", view=0, selected=0, running=false;
try {const saved=JSON.parse(localStorage.getItem("timetable-studio-v1"));if(saved && Object.keys(blank()).every(k=>Array.isArray(saved[k]))) model=saved;}catch{}
const content=document.querySelector("#content"), status=document.querySelector("#status");
// Old saved sections have no semester; keep every existing record and let the user assign it.
model.sections.forEach(s=>{if(!Number.isInteger(s.semester)||s.semester<1||s.semester>8)s.semester=null;});
const sectionLabel=s=>s.semester?'Semester '+s.semester+' — '+s.name:'Semester not set — '+s.name;
const semesterOptions=(current=null)=>'<option value="" disabled'+(current===null?' selected':'')+'>Select semester</option>'+Array.from({length:8},(_,i)=>'<option value="'+(i+1)+'"'+(current===i+1?' selected':'')+'>Semester '+(i+1)+'</option>').join("");
const esc=x=>String(x).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const opts=(items,fn=x=>x.name)=>items.map((x,i)=>'<option value="'+i+'">'+esc(fn(x))+'</option>').join("");
const field=(label,id,type="text",extra="")=>'<div class="field"><label for="'+id+'">'+label+'</label><input id="'+id+'" name="'+id+'" type="'+type+'" '+extra+' required></div>';
const select=(label,id,options)=>'<div class="field"><label for="'+id+'">'+label+'</label><select id="'+id+'" name="'+id+'" required>'+options+'</select></div>';
const panel=(title,body)=>'<div class="panel"><h2>'+title+'</h2>'+body+'</div>';
const form=(fields,button)=>'<form id="entry" class="row">'+fields+'<button class="primary" type="submit">'+button+'</button></form>';
const table=(headers,rows)=>rows.length?'<div class="scroll"><table><thead><tr>'+headers.map(h=>'<th>'+h+'</th>').join("")+'</tr></thead><tbody>'+rows.map(r=>'<tr>'+r.map(c=>'<td>'+c+'</td>').join("")+'</tr>').join("")+'</tbody></table></div>':'<div class="empty">No records yet. Add one above.</div>';
const remove=(key,i)=>'<button type="button" data-remove="'+key+'" data-id="'+i+'">Remove</button>';
function message(msg,error=false){status.innerHTML='<div class="status'+(error?' error':'')+'">'+esc(msg)+'</div>';}
function persist(){schedule=null;try{localStorage.setItem("timetable-studio-v1",JSON.stringify(model));}catch{}}
function nameValue(id){const name=document.getElementById(id).value.trim();if(!name||/[\r\n\t]/.test(name)||new TextEncoder().encode(name).length>31)throw Error("Enter a name of 1–31 bytes without tabs or newlines.");return name;}
const val=id=>Number(document.getElementById(id).value);
function add(key,record,max){if(model[key].length>=max)throw Error("Maximum records reached.");model[key].push(record);persist();message("Record added. Generate a timetable when ready.");render();}
function unique(key,name){if(model[key].some(x=>x.name.toLowerCase()===name.toLowerCase()))throw Error("This name already exists.");}
function loadDemo(){
 if(model.teachers.length||model.subjects.length||model.rooms.length||model.sections.length){if(!confirm("Replace your existing records with sample data?"))return;}
 model=blank();
 model.teachers=["Prof Rao","Prof Anita","Prof Kumar","Prof Ravi","Prof Priya"].map(name=>({name}));
 model.rooms=[{name:"R101",capacity:65,lab:0},{name:"R102",capacity:60,lab:0},{name:"CS-LAB",capacity:65,lab:1}];
 model.sections=[{semester:3,name:"CSE-A",strength:60},{semester:3,name:"CSE-B",strength:55}];
 for(let section=0;section<2;section++)[["DSA",0,4,1],["OS",1,4,1],["Maths",2,4,1],["OOP",3,3,1],["DSA Lab",4,2,2]].forEach(([name,teacher,sessions,duration])=>model.subjects.push({name,section,teacher,sessions,duration}));
 model.blocks=[{type:0,id:0,day:0,period:0},{type:1,id:2,day:2,period:0}];
 persist();message("Sample data loaded. Click Generate timetable.");render();
}
function switchTab(next){tab=next;document.querySelector("#heading").textContent=titles[tab];document.querySelectorAll(".nav").forEach(b=>b.classList.toggle("active",b.dataset.tab===tab));render();}
function deleteRecord(key,i){
 if(!confirm("Remove this record?"))return;
 if(key==="teachers"||key==="sections"){
  const field=key==="teachers"?"teacher":"section";
  if(model.subjects.some(s=>s[field]===i)){message("Remove subjects assigned to this record first.",true);return;}
  model.subjects.forEach(s=>{if(s[field]>i)s[field]--;});
 }
 if(["teachers","rooms","sections"].includes(key)){
  const type=["teachers","rooms","sections"].indexOf(key);
  model.blocks=model.blocks.filter(b=>!(b.type===type&&b.id===i));
  model.blocks.forEach(b=>{if(b.type===type&&b.id>i)b.id--;});
 }
 model[key].splice(i,1);persist();message("Record removed.");render();
}
function render(){
 if(tab==="overview"){
  content.innerHTML='<div class="hero"><h2>Schedule lectures without clashes.</h2><p>Organise teachers, classrooms, labs and sections, then generate a verified weekly timetable in seconds using the C backtracking engine.</p><div class="actions"><button class="secondary" id="demo">Load sample data</button><button class="secondary" id="go">View timetable</button></div></div><div class="cards">'+[["Teachers","teachers"],["Rooms & labs","rooms"],["Sections","sections"],["Subject records","subjects"]].map(([label,k])=>'<div class="metric"><span>'+label+'</span><strong>'+model[k].length+'</strong></div>').join("")+'</div><div class="split">'+panel("Getting started",'<ol class="steps"><li>Add teachers, rooms and sections.</li><li>Assign subjects and weekly sessions.</li><li>Set unavailable periods if required.</li><li>Generate, view and export your timetable.</li></ol>')+panel("Scheduling rules",'<p>5 weekdays · 6 periods per day · 1-hour lunch</p><p>Teacher, room and section conflicts prevented. Room capacity checked. Labs receive 2 consecutive periods and cannot cross lunch.</p><button id="reset" class="danger">Clear all records</button>')+'</div>';
  document.querySelector("#demo").onclick=loadDemo;document.querySelector("#go").onclick=()=>switchTab("timetable");document.querySelector("#reset").onclick=()=>{if(confirm("Clear all records?")){model=blank();persist();message("All records cleared.");render();}};
 }else if(tab==="teachers"){
  content.innerHTML=panel("Add teacher",form(field("Teacher name","name","text",'maxlength="31" placeholder="e.g. Prof Rao"'),"Add teacher"))+panel("Teachers",table(["Teacher","Action"],model.teachers.map((t,i)=>[esc(t.name),remove("teachers",i)])));
  wire(()=>{const name=nameValue("name");unique("teachers",name);add("teachers",{name},20)});
 }else if(tab==="rooms"){
  content.innerHTML=panel("Add classroom or lab",form(field("Room name","name","text",'maxlength="31" placeholder="R101"')+field("Seating capacity","capacity","number",'min="1" max="500" value="60"')+select("Room type","lab",'<option value="0">Classroom</option><option value="1">Laboratory</option>'),"Add room"))+panel("Room inventory",table(["Room","Capacity","Type","Action"],model.rooms.map((r,i)=>[esc(r.name),r.capacity,r.lab?"Lab":"Classroom",remove("rooms",i)])));
  wire(()=>{const name=nameValue("name");unique("rooms",name);add("rooms",{name,capacity:val("capacity"),lab:val("lab")},15)});
 }else if(tab==="sections"){
  content.innerHTML=panel("Add section",form(select("Semester","semester",semesterOptions())+field("Section name","name","text",'maxlength="31" placeholder="CSE-A"')+field("Student strength","strength","number",'min="1" max="500" value="60"'),"Add section"))+panel("Sections",table(["Semester","Section","Students","Action"],model.sections.map((s,i)=>['<select aria-label="Semester for '+esc(s.name)+'" data-semester="'+i+'">'+semesterOptions(s.semester)+'</select>',esc(s.name),s.strength,remove("sections",i)])));
  const duplicate=(semester,name,ignore=-1)=>model.sections.some((s,i)=>i!==ignore&&s.semester===semester&&s.name.toLowerCase()===name.toLowerCase());
  wire(()=>{const name=nameValue("name"),semester=val("semester");if(!Number.isInteger(semester)||semester<1||semester>8)throw Error("Select a semester.");if(duplicate(semester,name))throw Error("This section already exists in the selected semester.");add("sections",{semester,name,strength:val("strength")},10)});
  content.querySelectorAll("[data-semester]").forEach(input=>input.onchange=()=>{const i=Number(input.dataset.semester),semester=Number(input.value);if(!Number.isInteger(semester)||semester<1||semester>8||duplicate(semester,model.sections[i].name,i)){message("This section already exists in the selected semester.",true);render();return;}model.sections[i].semester=semester;persist();message("Semester updated. Generate a timetable when ready.");render();});
 }else if(tab==="subjects"){
  const ready=model.teachers.length&&model.sections.length&&model.rooms.length;
  content.innerHTML=panel("Assign subject",ready?form(field("Subject name / code","name","text",'maxlength="31" placeholder="DSA"')+select("Section","section",opts(model.sections,sectionLabel))+select("Teacher","teacher",opts(model.teachers))+select("Session type","duration",'<option value="1">Theory · 1 period</option><option value="2">Lab · 2 periods</option>')+field("Sessions per week","sessions","number",'min="1" max="5" value="4"'),"Add subject"):'<p>Add at least one teacher, room and section first.</p>')+panel("Subject assignments",table(["Subject","Section","Teacher","Weekly sessions","Type","Action"],model.subjects.map((s,i)=>[esc(s.name),esc(sectionLabel(model.sections[s.section])),esc(model.teachers[s.teacher].name),s.sessions,s.duration===2?"Lab":"Theory",remove("subjects",i)])));
  if(ready)wire(()=>{const name=nameValue("name"),section=val("section");if(model.subjects.some(s=>s.section===section&&s.name.toLowerCase()===name.toLowerCase()))throw Error("This subject already exists for this section.");add("subjects",{name,section,teacher:val("teacher"),sessions:val("sessions"),duration:val("duration")},60)});
 }else if(tab==="availability"){
  const groups=[model.teachers,model.rooms,model.sections];
  content.innerHTML=panel("Block an unavailable period",form(select("Resource type","type",'<option value="0">Teacher</option><option value="1">Room</option><option value="2">Section</option>')+select("Resource","resource",opts(groups[0]))+select("Day","day",opts(dayNames,x=>x))+select("Period","period",opts(periodNames,x=>x)),"Block period"))+panel("Unavailable periods",table(["Resource","Day","Period","Action"],model.blocks.map((b,i)=>[esc(b.type===2?sectionLabel(groups[b.type][b.id]):groups[b.type][b.id].name),dayNames[b.day],periodNames[b.period],remove("blocks",i)])));
  document.querySelector("#type").onchange=()=>document.querySelector("#resource").innerHTML=opts(groups[val("type")],val("type")===2?sectionLabel:x=>x.name);
  wire(()=>{const b={type:val("type"),id:val("resource"),day:val("day"),period:val("period")};if(model.blocks.some(x=>JSON.stringify(x)===JSON.stringify(b)))throw Error("This period is already blocked.");add("blocks",b,1350)});
 }else if(tab==="timetable")renderSchedule();
 content.querySelectorAll("[data-remove]").forEach(b=>b.onclick=()=>deleteRecord(b.dataset.remove,Number(b.dataset.id)));
}
function wire(fn){document.querySelector("#entry").onsubmit=e=>{e.preventDefault();try{fn();}catch(err){message(err.message,true);}};}
function payload(){
 const a=[];model.teachers.forEach(t=>a.push(["T",t.name]));model.rooms.forEach(r=>a.push(["R",r.name,r.capacity,r.lab]));model.sections.forEach(c=>a.push(["C",c.name,c.strength]));model.subjects.forEach(s=>a.push(["S",s.name,s.section,s.teacher,s.sessions,s.duration]));model.blocks.forEach(b=>a.push(["B",b.type,b.id,b.day,b.period]));return a.map(x=>x.join("\t")).join("\n");
}
async function generate(){
 if(running)return;
 if(!model.teachers.length||!model.rooms.length||!model.sections.length||!model.subjects.length){message("Add teachers, rooms, sections and subjects first, or load sample data.",true);return;}
 running=true;schedule=null;const before=JSON.stringify(model);const button=document.querySelector("#generate");button.disabled=true;button.textContent="Generating…";message("Searching for a valid timetable…");
 try{
  const response=await fetch("/generate",{method:"POST",headers:{"Content-Type":"text/plain"},body:payload()});const result=await response.text();
  if(!response.ok)throw Error(result);
  const [head,...lines]=result.trim().split("\n");const [code,detail]=head.split("\t");
  if(code!=="OK")throw Error(detail||"Generation failed.");
  if(before!==JSON.stringify(model))throw Error("Data changed during generation. Please generate again.");
  schedule={states:detail,rows:lines.map(l=>l.split("\t").map(Number))};view=0;selected=0;switchTab("timetable");message("Timetable generated successfully. All scheduling constraints verified in C.");
 }catch(e){message(e.message,true);if(tab==="timetable")renderSchedule();}
 finally{running=false;button.disabled=false;button.innerHTML="Generate timetable <span>→</span>";}
}
function renderSchedule(){
 if(!schedule){content.innerHTML=panel("Your weekly timetable",'<p>Generate a timetable to display the weekly schedule.</p><button id="make" class="primary">Generate timetable</button>');document.querySelector("#make").onclick=generate;return;}
 const groups=[model.sections,model.teachers,model.rooms], group=groups[view];if(selected>=group.length)selected=0;
 const blockType=[2,0,1][view];
 function cell(d,p){
  const row=schedule.rows.find(([c,day,period,id,r])=>day===d&&period===p&&id>=0&&(view===0?c===selected:view===1?model.subjects[id].teacher===selected:r===selected));
  if(!row){const blocked=model.blocks.some(b=>b.type===blockType&&b.id===selected&&b.day===d&&b.period===p);return '<div class="lesson '+(blocked?'blocked':'free')+'">'+(blocked?'Unavailable':'Free')+'</div>';}
  const [c,,,id,r]=row,s=model.subjects[id];return '<div class="lesson '+(s.duration===2?'lab':'')+'"><strong>'+esc(s.name)+'</strong><small>'+esc(model.teachers[s.teacher].name)+'</small><small>'+esc(model.rooms[r].name)+' · '+esc(sectionLabel(model.sections[c]))+'</small></div>';
 }
 content.innerHTML=panel("Weekly timetable",'<div class="row filters">'+select("View by","view",'<option value="0">Section</option><option value="1">Teacher</option><option value="2">Room</option>')+select("Select resource","resource",opts(group,view===0?sectionLabel:x=>x.name))+'<button class="secondary" id="csv">Download CSV</button><button class="secondary" id="print">Print</button></div><p class="note"><span class="tag">Verified by C engine</span> · '+esc(schedule.states)+' search states · Monday–Friday</p><div class="scroll"><table class="schedule"><thead><tr><th>Day</th>'+periodNames.map((p,i)=>(i===3?'<th class="lunch">12–1</th>':'')+'<th>Period '+(i+1)+'<br>'+p+'</th>').join("")+'</tr></thead><tbody>'+dayNames.map((d,i)=>'<tr><th>'+d+'</th>'+periodNames.map((_,p)=>(p===3?'<td class="lunch">Lunch</td>':'')+'<td>'+cell(i,p)+'</td>').join("")+'</tr>').join("")+'</tbody></table></div><p class="note">Blue: theory · Purple: lab · Grey: free · Orange: unavailable. Each lab occupies two adjacent periods.</p>');
 document.querySelector("#view").value=view;document.querySelector("#resource").value=selected;
 document.querySelector("#view").onchange=e=>{view=Number(e.target.value);selected=0;renderSchedule();};
 document.querySelector("#resource").onchange=e=>{selected=Number(e.target.value);renderSchedule();};
 document.querySelector("#csv").onclick=download;document.querySelector("#print").onclick=()=>window.print();
}
function download(){
 const rows=[["Semester","Section","Day","Period","Time","Subject","Teacher","Room","Type"]];
 schedule.rows.forEach(([c,d,p,id,r])=>{const s=model.subjects[id];rows.push([model.sections[c].semester??"",model.sections[c].name,dayNames[d],p+1,periodNames[p],s?s.name:model.blocks.some(b=>b.type===2&&b.id===c&&b.day===d&&b.period===p)?"BLOCKED":"FREE",s?model.teachers[s.teacher].name:"",s?model.rooms[r].name:"",s?s.duration===2?"Lab":"Theory":""]);});
 const csv=rows.map(row=>row.map(v=>{let s=String(v);if(/^[=+@-]/.test(s))s="'"+s;return '"'+s.replace(/"/g,'""')+'"';}).join(",")).join("\r\n");
 const a=document.createElement("a");a.href=URL.createObjectURL(new Blob(["\ufeff",csv],{type:"text/csv;charset=utf-8"}));a.download="timetable.csv";a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);
}
document.querySelectorAll(".nav").forEach(b=>b.onclick=()=>switchTab(b.dataset.tab));
document.querySelector("#generate").onclick=generate;
render();
