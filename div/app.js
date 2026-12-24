const $=q=>document.querySelector(q), tabs=['Overzicht','Boekingen','Voorwaarden','Inzichten','Ontwikkelaar']
const days=['Maandag','Dinsdag','Woensdag','Donderdag','Vrijdag','Zaterdag','Zondag']
const esc=x=>String(x).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const fmt=(t,year=true)=>t?new Date(typeof t==='number'?t*1000:t).toLocaleString('nl-BE',{timeZone:'Europe/Brussels',weekday:'short',day:'numeric',month:'short',year:year?'numeric':undefined,hour:'2-digit',minute:'2-digit'}):'—'
const tile=(a,b,c)=>'<div class="tile"><small>'+a+'</small><strong>'+b+'</strong><small>'+c+'</small></div>'
const grid=(...items)=>'<div class="grid">'+items.join('')+'</div>'
const table=(cols,rows,empty='Nog geen gegevens')=>rows.length?'<table><thead><tr>'+cols.map(h=>'<th>'+h+'</th>').join('')+'</tr></thead><tbody>'+rows.map(r=>'<tr>'+r.map(v=>'<td>'+v+'</td>').join('')+'</tr>').join('')+'</tbody></table>':'<p class="empty">'+empty+'</p>'
const card=(title,body)=>'<article><h2>'+title+'</h2>'+body+'</article>'
const field=(text,name,type,val,attrs='')=>'<label>'+text+'<input required name="'+name+'" type="'+type+'" value="'+esc(val)+'" '+attrs+'></label>'
let page=0,d
async function load(){
 try{
  const res=await fetch('api')
  if(res.status===401) return location.reload()
  if(!res.ok) throw Error()
  d=await res.json()
  render()
 }catch{$('aside').textContent='Laden mislukt. Controleer de verbinding en vernieuw.'}
}
function render(){
 const {config:c,state:s,choices,count,runs,periods,closed,censored}=d
 const bookings=c.bookings||[], seen=s.observed||[], rev=c.revision||0
 const ok=s.status==='ok', latest=s.success, old=!ok||Date.now()/1000-latest>7200
 $('nav').innerHTML=tabs.map((x,i)=>'<button data-page="'+i+'" class="'+(page===i?'on':'')+'">'+x+'</button>').join('')
 let html='<h1>'+['Afspraken in Alken','Mijn boekingen','Voorwaarden','Beschikbaarheid','Ontwikkelaarslog'][page]+'</h1>'
 if(page===0){
  html+=grid(tile('Passend',latest?choices.length:'—','volgens je voorwaarden'),tile('Waargenomen',latest?seen.length:'—','laatste geldige meting'),tile('Boekingen',bookings.length,'zelf geregistreerd'),tile('Controles',count,'sinds de start'))
  if(!ok&&s.status)html+='<div class="warn">'+(s.blocked?'De site weigerde toegang. De monitor is gestopt tot je hem zelf hervat. ':s.status.startsWith('gedeeltelijk')?'Eerste week vol. Vervolg onbekend. ':s.status==='afgebroken'?'Vorige controle afgebroken. ':'Controle mislukt. ')+(latest?'De vorige resultaten staan hieronder.':'Er is nog geen betrouwbaar resultaat.')+'</div>'
  if(ok&&s.full&&!old)html+='<div class="note">DIV meldt dat de agenda volledig volboekt is. De monitor blijft kijken of er iets vrijkomt.</div>'
  html+=card('Monitor '+(d.due?'<em>Ingepland</em>':'<em>Planning uit</em>'),'<div class="fields"><div>Laatste poging<br><small>'+fmt(s.checked)+'</small></div><div>Laatste succes<br><small>'+fmt(latest)+'</small></div><div>Volgende controle<br><small>'+fmt(d.due)+'</small></div></div>')
  html+=card('Vrije tijden bij de laatste meting','<div class="row"><small>'+c.days.map(i=>days[i-1]).join(' · ')+' &nbsp; '+c.start+' – '+c.end+' · max. '+c.weekly+' per week</small><button class="light" data-page="2">Aanpassen</button></div>'+
  (rev!==s.revision&&rev?'<p>Voorwaarden gewijzigd. Voorbeeld op de vorige meting, actief bij de volgende controle.</p>':'')+
  (latest&&(old||!d.due)?'<p>Historische weergave. Controleer de actuele beschikbaarheid bij DIV.</p>':'')+
  table(['Afspraak','Selectie'],seen.map(t=>[fmt(t),choices.includes(t)?'<em>Passend</em>':bookings.includes(t.slice(0,16))?'Geregistreerd':'Buiten selectie']),s.full?'De agenda was volledig volboekt.':'Nog geen vrije tijden waargenomen.'))
 }
 if(page===1){
  html+=card('Bevestigde afspraken','<p>Registreer alleen afspraken die je zelf al bij DIV hebt geboekt. Verwijderen annuleert geen afspraak bij DIV.</p><form id="book">'+field('Belgische datum en tijd','slot','datetime-local','')+'<button>Boeking registreren</button></form>')
  html+=card('Agenda-export',table(['Lokale tijd','Acties'],bookings.map(t=>[t.replace('T',' · '),'<a href="calendar.ics?slot='+encodeURIComponent(t)+'">.ics</a> <button class="light" data-remove="'+t+'">Verwijder</button>']),'Geen boekingen geregistreerd.')+(bookings.length?'<p>Elk agenda-item duurt 10 minuten.</p><a href="calendar.ics">Alles exporteren (.ics)</a>':''))
 }
 if(page===2){
  html+=card('Weekplanning · versie '+rev,'<form id="settings"><div class="fields">'+days.map((name,i)=>'<label>'+name+'<select name="d'+i+'">'+['Uit','Voorkeur','Reserve'].map((v,k)=>'<option value="'+k+'" '+((c.days.includes(i+1)?1:c.reserve.includes(i+1)?2:0)===k?'selected':'')+'>'+v+'</option>').join('')+'</select></label>').join('')+'</div><h2>Tijden en aantallen</h2><div class="fields">'+field('Vanaf','start','time',c.start)+field('Tot en met','end','time',c.end)+field('Eerste voorkeur','first','time',c.preferred[0])+field('Tweede voorkeur','second','time',c.preferred[1])+field('Per dag','daily','number',c.daily,'min="1" max="'+d.limits.daily+'"')+field('Per week','weekly','number',c.weekly,'min="1" max="'+d.limits.weekly+'"')+'</div><p>Kies twee tijden met 10 minuten verschil binnen je venster. Reserve vult alleen de resterende ruimte in de zichtbare week. Geregistreerde boekingen tellen mee.</p><button>Voorwaarden opslaan</button></form>')
  const a=c.alerts||{}, link='https://ntfy.sh/'+a.topic
  html+=card('Meldingen op je telefoon '+(a.on?'<em>Aan</em>':'<em>Uit</em>'),a.on
   ?'<p>1. Installeer de gratis app <b class="plain">ntfy</b> uit de App Store of Play Store.<br>2. Tik in de app op + en vul deze naam in:</p><p><code>'+esc(a.topic)+'</code></p><p>Je krijgt een bericht bij elke nieuwe vrije tijd. Tijden die bij je voorwaarden passen staan bovenaan. Wie deze naam kent, kan de berichten meelezen. Er staan alleen vrije tijden in.</p><button data-alerts="on">Stuur proefmelding</button> <button class="light" data-alerts="off">Uitzetten</button>'
   :'<p>Krijg een bericht zodra er een tijd vrijkomt, ook buiten je voorwaarden. Werkt met de gratis app ntfy.</p><button data-alerts="on">Aanzetten</button>')
  html+=card('Automatisch boeken '+(c.auto?'<em>Voorbereiden</em>':'<em>Uit</em>'),'<p><strong>Boekt nog niet.</strong> Later boekt dit alleen tijden die bij je voorwaarden passen. '+(!c.auto
   ?'Zet dit aan om het voor te bereiden. Bij de eerste vrije tijd opent de monitor dan één keer het boekingsformulier van DIV, om te zien welke gegevens het vraagt. Hij vult niets in en verstuurt niets. Die ene tijd kan daardoor wel even bezet lijken voor anderen.</p><button data-auto="on">Voorbereiden</button>'
   :d.form?'Het formulier is bekeken op '+fmt(d.form.at)+'. '+(d.form.captcha?'Het bevat een CAPTCHA, dus automatisch boeken kan niet. ':'')+'Gevraagde gegevens:</p>'+table(['Veld','Verplicht'],d.form.fields.map(f=>[esc(f.label||f.type),f.required?'Ja':'Nee']))+'<button class="light" data-auto="off">Uitzetten</button>'
   :'Wacht op de eerste vrije tijd om het formulier te bekijken. Daarbij wordt niets ingevuld of verstuurd.</p><button class="light" data-auto="off">Uitzetten</button>'))
 }
 if(page===3){
  html+=grid(tile('Mediaan',closed?d.median+' min':'—','eerste tot laatste zichtbare tijd · n = '+closed),tile('Open einde',censored,'rechtsgecensureerd'),tile('Waarnemingsreeksen',periods.length,'inclusief terugkeer'))
  const known=periods.filter(p=>!p.cut)
  if(d.since)html+='<p>Meetvenster vanaf '+fmt(d.since)+'. Het archief bewaart de laatste 4320 controles.</p>'
  if(known.length){
   const bars=fn=>Object.entries(known.reduce((m,p)=>{let k=fn(new Date(p.first*1000));m[k]=(m[k]||0)+1;return m},{})).sort().map(([k,n])=>'<div class="row bar"><span>'+k+'</span><meter max="'+known.length+'" value="'+n+'"></meter>'+n+'</div>').join('')
   html+=grid(card('Eerst gezien per dag',bars(t=>t.toLocaleDateString('nl-BE',{weekday:'long',timeZone:'Europe/Brussels'}))),card('Eerst gezien per uur',bars(t=>t.toLocaleTimeString('nl-BE',{hour:'2-digit',timeZone:'Europe/Brussels'})+' u')))
  }
  html+=card('Per tijdslot','<p>Een verdwijning is geen bewijs van boeking. Alleen vergelijkbare datums tellen mee. Onbekende start en open einde blijven apart. De mediaan gebruikt alleen afgesloten reeksen en is een ondergrens. Fouten en ontbrekende dagen sluiten geen reeks af.</p>'+table(['Afspraak','Eerst gezien','Laatst gezien','Verschenen tussen','Verdwenen tussen','Vooruit'],periods.map(p=>[fmt(p.slot),p.cut?'Voor het meetvenster':fmt(p.first),fmt(p.last),p.before?fmt(p.before)+' – '+fmt(p.first):'Onbekend',p.gone?fmt(p.last)+' – '+fmt(p.gone):'Open einde',p.cut?'—':p.lead+' dagen']),'Nog geen geldige waarnemingen.'))
 }
 if(page===4) html+=card('Laatste 100 van '+count+' controles',table(['Tijd','Resultaat','Duur','Gezien','Passend','Vergelijkbare dagen','Versie','Tijdlijn'],runs.map(r=>[fmt(r.at),esc(r.status),r.seconds===undefined?'—':r.seconds+' s',r.full?'Volboekt':r.observed?.length??'—',r.matches?.length??'—',r.coverage?.join(', ')||'Geen',r.revision??'—',r.trace?.length?'<details><summary>Stappen</summary>'+r.trace.map(esc).join('<br>')+'</details>':'—'])))
 $('section').innerHTML=html+'<footer>DIV Alken &nbsp; / &nbsp; Invoer inschrijving · Europe/Brussels &nbsp; · &nbsp; Alleen lezen bij DIV</footer>'
}
async function post(body){
 try{
  const res=await fetch('api',{method:'POST',headers:{'Content-Type':'application/json','X-DIV':'1'},body:JSON.stringify({...body,revision:d.config.revision||0})})
  if(!res.ok){$('aside').textContent=res.status===409?'Gegevens gewijzigd. Vernieuw eerst.':'Ongeldige invoer. Controleer dagen en tijden.';window.scrollTo(0,0);return}
  $('aside').textContent='Opgeslagen. De volgende controle gebruikt deze gegevens.'
  await load();window.scrollTo(0,0)
 }catch{$('aside').textContent='Verbinding verbroken. Vernieuw voor je opnieuw probeert.'}
}
document.onclick=async e=>{
 if(e.target.id==='logout'){await fetch('logout',{method:'POST',headers:{'Content-Type':'application/json','X-DIV':'1'},body:'{}'});return location.reload()}
 const x=e.target.dataset
 if(x.page!==undefined){page=+x.page;$('aside').textContent='';load()}
 if(x.alerts)post({action:'alerts',on:x.alerts==='on'})
 if(x.auto)post({action:'auto',on:x.auto==='on'})
 if(x.remove&&confirm('Alleen deze lokale registratie verwijderen?'))post({action:'remove',slot:x.remove})
}
document.onsubmit=e=>{
 e.preventDefault()
 const f=Object.fromEntries(new FormData(e.target))
 if(e.target.id==='book')return post({action:'add',slot:f.slot})
 const group=v=>days.flatMap((_,i)=>f['d'+i]===v?[i+1]:[])
 post({action:'settings',days:group('1'),reserve:group('2'),start:f.start,end:f.end,preferred:[f.first,f.second],daily:+f.daily,weekly:+f.weekly})
}
setInterval(()=>{if([0,3,4].includes(page))load()},60000)
load()
