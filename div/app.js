const $ = q => document.querySelector(q), $$ = q => [...document.querySelectorAll(q)]
const esc = x => String(x).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const ZONE = 'Europe/Brussels', HORIZON = 63
const DAYS = ['maandag','dinsdag','woensdag','donderdag','vrijdag','zaterdag','zondag']
const PARTS = [['Nacht','0–6 uur'],['Ochtend','6–12 uur'],['Middag','12–18 uur'],['Avond','18–24 uur']]

// Slots are Belgian wall time ("2027-02-15T15:00+01:00"), so date and time are read from the text.
const dayOf = s => s.slice(0,10), timeOf = s => s.slice(11,16)
const minutes = t => +t.slice(0,2)*60 + +t.slice(3,5)
const clock = m => String(Math.floor(m/60)).padStart(2,'0')+':'+String(m%60).padStart(2,'0')
const noon = day => new Date(day+'T12:00Z')
const plus = (day,n) => new Date(+noon(day)+n*864e5).toISOString().slice(0,10)
const weekday = day => noon(day).getUTCDay() || 7
// The year only matters when it is far away.
const year = day => day < plus(today(),330) ? undefined : 'numeric'
const words = (day,o) => noon(day).toLocaleDateString('nl-BE',{timeZone:'UTC',...o})
const long = day => words(day,{weekday:'long',day:'numeric',month:'long'})
const inZone = (t,o) => new Date(typeof t === 'number' ? t*1000 : t).toLocaleString('nl-BE',{timeZone:ZONE,...o})
const moment = t => t ? inZone(t,{weekday:'short',day:'numeric',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit'}) : '—'
const hour = t => inZone(t,{hour:'2-digit',minute:'2-digit'})
const dateOf = t => new Date(t*1000).toLocaleDateString('sv-SE',{timeZone:ZONE})
const now = () => Date.now()/1000
const today = () => dateOf(now())
const when = t => (dateOf(t) === today() ? 'om ' : inZone(t,{weekday:'short',day:'numeric',month:'short'})+' om ')+hour(t)
const table = (heads,rows,empty) => rows.length ? '<div class="scroll"><table><thead><tr>'+heads.map(h => '<th>'+h+'</th>').join('')+'</tr></thead><tbody>'+rows.map(r => '<tr>'+r.map(v => '<td>'+v+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>' : '<p>'+empty+'</p>'

let d, month, chosen, asking, kind = 'days', by = 'part', help = '', queue = Promise.resolve(), hush

const free = () => (d.state.observed || []).filter(s => Date.parse(s)/1000 > now() && !isBooked(s))
const booked = () => d.config.bookings || []
const fits = s => d.choices.includes(s)
const isBooked = s => booked().includes(s.slice(0,16))
const upcoming = () => booked().filter(s => dayOf(s) >= today())
const count = (n,one,more) => n+' '+(n === 1 ? one : more)
// Three colours, each with its own sign: booked, free and wanted, free.
const TAGS = {own:'✓ ',fit:'★ ',other:''}
const tag = (type,text) => '<b class="tag '+type+'">'+TAGS[type]+text+'</b>'

// Replace a part only when it changed, and keep the keyboard focus on the same control.
const drawn = {}
function put(root, html) {
  if (drawn[root] === html) return
  drawn[root] = html
  const box = $(root), active = box.contains(document.activeElement) && [...document.activeElement.attributes].find(a => a.name.startsWith('data-'))
  box.innerHTML = html
  // The page may not contain inline styles, so measures are set from here.
  for (const e of box.querySelectorAll('[data-h]')) e.style.setProperty('--h',e.dataset.h+'%')
  if (active) box.querySelector('['+active.name+'="'+CSS.escape(active.value)+'"]')?.focus({preventScroll:true})
}

function toast(text, bad) {
  $('#toast').textContent = text
  $('#toast').className = 'on'+(bad ? ' bad' : '')
  clearTimeout(hush)
  hush = setTimeout(() => $('#toast').className = '', bad ? 9000 : 2600)
}

async function load() {
  try {
    const res = await fetch('api')
    if (res.status === 401) return location.reload()
    if (!res.ok) throw Error()
    d = await res.json()
    render()
  } catch { toast('Het laden lukt niet. Hebt u internet?', true) }
}

// One change at a time, each built on the newest settings.
function change(make, done='Opgeslagen') {
  queue = queue.then(async () => {
    try {
      const res = await fetch('api',{method:'POST',headers:{'Content-Type':'application/json','X-DIV':'1'},body:JSON.stringify({...make(d.config),revision:d.config.revision || 0})})
      if (res.ok) toast(done)
      else toast(res.status === 409 ? 'Er was net iets veranderd. Probeer het nog eens.' : 'Dat kan niet. Kijk de dagen en uren na.', true)
      await load()
    } catch { toast('Geen verbinding. Er is niets opgeslagen.', true) }
  })
}
const settings = make => change(c => {
  const {days,reserve,start,end,preferred,daily,weekly} = c
  return {action:'settings',days,reserve,start,end,preferred,daily,weekly,...make(c)}
})

function render() {
  const slots = free(), wanted = slots.filter(fits)
  const first = wanted[0] || slots[0]
  if (!chosen || ![...slots,...booked()].some(s => dayOf(s) === chosen)) chosen = first && dayOf(first)
  month ||= (chosen || upcoming()[0] || today()).slice(0,7)
  renderStatus(slots, wanted)
  // With nothing new, the booked appointments come first.
  $('.stage').classList.toggle('empty',!slots.length)
  renderCalendar(slots)
  renderDay(slots)
  renderUpcoming()
  renderSwitches()
  renderConditions()
  renderChecks()
  renderMoments()
  renderBookings()
  renderRecords()
}

function renderStatus(slots, wanted) {
  const s = d.state, seen = s.success, n = slots.length, w = wanted.length, own = upcoming().length
  $('#headline').textContent = !seen ? 'We hebben nog niet gekeken'
    : w ? count(w,'nieuwe afspraak past','nieuwe afspraken passen')+' bij u'
    : n ? count(n,'nieuwe afspraak vrij','nieuwe afspraken vrij')
    : 'Geen nieuwe afspraken vrij'
  $('#summary').textContent = [
    !seen ? 'De eerste keer moet nog komen.' : w ? 'Tik op een dag met een ster om de uren te zien.' : n ? 'Ze vallen niet op een dag of uur dat u wilt.' : '',
    !w && own ? 'U hebt zelf al '+count(own,'afspraak','afspraken')+' geboekt.' : '',
    seen ? 'Laatst gekeken '+when(seen)+'.' : '',
  ].filter(Boolean).join(' ')
  const failed = s.status && s.status !== 'ok'
  const warning = s.blocked ? 'DIV laat ons niet meer kijken. Vraag hulp aan wie deze app beheert.'
    : failed ? 'Kijken bij DIV lukte daarnet niet.'+(seen ? ' U ziet wat er de vorige keer vrij was.' : '')
    : !d.due ? 'Het automatisch kijken staat uit. Vraag hulp aan wie deze app beheert.'
    : seen && now()-seen > 7200 ? 'We hebben al meer dan twee uur niet kunnen kijken.' : ''
  $('#warning').textContent = warning
  $('#warning').hidden = !warning
}

function renderCalendar(slots) {
  const start = today(), end = plus(start,HORIZON), dates = {}, own = {}
  for (const s of slots) (dates[dayOf(s)] ||= []).push(s)
  for (const s of booked()) (own[dayOf(s)] ||= []).push(s)
  const months = new Set([month])
  for (let day = start; day <= end; day = plus(day,1)) months.add(day.slice(0,7))
  for (const day of [...Object.keys(dates),...Object.keys(own)]) if (day >= start) months.add(day.slice(0,7))
  put('#months',[...months].sort().map(m => {
    const n = slots.filter(s => s.startsWith(m)).length
    return '<button data-month="'+m+'" aria-pressed="'+(m === month)+'">'+words(m+'-01',{month:'long',year:year(m+'-01')})+(n ? '<b>'+n+' vrij</b>' : '')+'</button>'
  }).join(''))
  const tabs = $('#months'), tab = $('#months [aria-pressed=true]')
  tabs.scrollLeft = tab.offsetLeft-tabs.offsetLeft-(tabs.clientWidth-tab.offsetWidth)/2

  let html = DAYS.map(n => '<span class="head">'+n.slice(0,2)+'</span>').join('')
  for (let i=1; i<weekday(month+'-01'); i++) html += '<span></span>'
  for (let day = month+'-01'; day.startsWith(month); day = plus(day,1)) {
    const list = dates[day] || [], mine = (own[day] || []).length, good = list.filter(fits).length, rest = list.length-good
    const number = '<span class="number">'+(+day.slice(8))+'</span>'
    if (!list.length && !mine) {
      html += '<span class="cell'+(day < start ? ' past' : day === start ? ' today' : '')+'">'+number+'</span>'
      continue
    }
    const label = [mine && mine+' geboekt',good && good+(good === 1 ? ' past' : ' passen')+' bij u',rest && rest+' ook vrij'].filter(Boolean).join(', ')
    html += '<button class="cell busy" data-day="'+day+'" aria-pressed="'+(day === chosen)+'" aria-label="'+long(day)+': '+label+'">'+number
      +(mine ? tag('own','<i>'+mine+'</i><em>geboekt</em>') : '')+(good ? tag('fit',good+'<em> vrij</em>') : '')+(rest ? tag('other',rest+'<em> vrij</em>') : '')+'</button>'
  }
  put('#calendar',html)
}

function renderDay(slots) {
  const site = text => '<a class="go" href="'+esc(d.url)+'" target="_blank" rel="noopener noreferrer"'+(text ? ' data-go>'+text : '>Zelf kijken bij DIV')+'</a>'
  const open = slots.filter(s => dayOf(s) === chosen), mine = booked().filter(s => dayOf(s) === chosen)
  if (!open.length) asking = false
  if (!chosen) {
    put('#day',(d.state.success ? '<h2>Geen nieuwe afspraken</h2><p>Bij DIV is nu niets vrij.' : '<h2>Nieuwe afspraken</h2><p>Nog niet bekend.')+(d.config.alerts?.on ? ' U krijgt een bericht zodra er iets vrijkomt.' : ' Zet het bericht op uw telefoon aan, dan hoort u het zodra er iets vrijkomt.')+'</p>'+site())
    return
  }
  // Booking happens at DIV, so ask afterwards which time it became.
  if (asking) {
    put('#day','<h2>Is het boeken gelukt?</h2><p>Tik op het uur dat u bij DIV hebt geboekt op '+long(chosen)+'.</p><div class="choices">'
      +open.map(s => '<button data-book="'+s.slice(0,16)+'">'+timeOf(s)+'</button>').join('')+'</div><button class="quiet" data-done>'+(mine.length ? 'Klaar' : 'Nee, ik heb niets geboekt')+'</button>')
    return
  }
  put('#day','<h2>'+long(chosen)+'</h2><ul>'
    +mine.map(s => '<li>'+tag('own',timeOf(s))+'<span>geboekt</span></li>').join('')
    +open.map(s => fits(s) ? '<li>'+tag('fit',timeOf(s))+'<span>past bij u</span></li>' : '<li>'+tag('other',timeOf(s))+'<span>ook vrij</span></li>').join('')
    +'</ul>'+(open.length ? site('Boeken bij DIV')+'<p class="hint">De website van DIV gaat open. Daar boekt u zelf.</p>' : ''))
}

function renderUpcoming() {
  const days = {}
  for (const s of upcoming()) (days[dayOf(s)] ||= []).push(s)
  const list = Object.entries(days)
  put('#upcoming','<h2>Al geboekt</h2>'+(list.length
    ? '<ul>'+list.slice(0,4).map(([day,times]) => '<li><span>'+words(day,{weekday:'short',day:'numeric',month:'long',year:year(day)})+'</span>'+times.map(s => tag('own',timeOf(s))).join('')+'</li>').join('')+'</ul>'+(list.length > 4 ? '<p>En nog '+count(list.length-4,'dag','dagen')+'.</p>' : '')
    : '<p>U hebt nog geen afspraken geboekt.</p>')+'<a class="quiet" href="#bookings">Aanpassen</a>')
}

function renderSwitches() {
  const a = d.config.alerts || {}, auto = !!d.config.auto
  const set = (id,on,text) => { $(id).setAttribute('aria-checked',on); $(id+' small').textContent = text }
  set('#alerts',!!a.on,a.on ? 'Aan: u hoort het als er iets vrijkomt' : 'Uit')
  set('#auto',auto,auto ? 'Aangevraagd, boekt nog niet zelf' : 'Uit, boekt nog niet zelf')
  const text = {
    alerts:a.on && '<h2>Zo krijgt u de berichten</h2><ol><li>Zet de gratis app <strong>ntfy</strong> op uw telefoon, uit de App Store of Play Store.</li><li>Open de app, tik op + en vul deze naam in:<br><code>'+esc(a.topic)+'</code></li><li>Tik hieronder op “Stuur een proefbericht”.</li></ol><p>Geef deze naam aan niemand door. Wie hem kent, kan uw berichten lezen.</p><button data-trial>Stuur een proefbericht</button> ',
    auto:auto && '<h2>Automatisch boeken werkt nog niet</h2><p>'+(d.form
      ? 'We hebben het formulier van DIV bekeken. '+(d.form.captcha ? 'DIV controleert of een mens het invult, dus vanzelf boeken kan niet. ' : '')+'DIV vraagt: '+d.form.fields.map(f => esc(f.label || f.type)+(f.required ? ' (verplicht)' : '')).join(', ')+'.'
      : 'Bij de eerste vrije tijd openen we één keer het formulier van DIV, om te zien wat het vraagt. Er wordt niets ingevuld of verstuurd. Die ene tijd kan daardoor even bezet lijken voor anderen.')+'</p><p>Boek dus voorlopig altijd zelf. Later boekt de app alleen tijden met een ster.</p>',
  }[help]
  $('#help').hidden = !text
  put('#help',text ? text+'<button class="quiet" data-close>Sluiten</button>' : '')
}

function renderConditions() {
  const c = d.config
  for (const k of ['days','reserve']) $('#kind-'+k).setAttribute('aria-pressed',kind === k)
  $('#weekdays').setAttribute('aria-label',kind === 'days' ? 'Liefst op' : 'Desnoods op')
  put('#weekdays',DAYS.map((n,i) => '<button data-weekday="'+(i+1)+'" aria-pressed="'+c[kind].includes(i+1)+'" aria-label="'+n+'">'+n.slice(0,2)+'</button>').join(''))
  $('#kind-note').textContent = kind === 'days' ? 'Op de blauwe dagen wilt u het liefst een afspraak.' : c.reserve.length ? 'De blauwe dagen tellen alleen mee als er op uw gewone dagen te weinig vrij is.' : 'Nu geen. Tik op een dag die ook mag als het moet.'
  $$('[data-daily]').forEach(e => e.setAttribute('aria-pressed',+e.dataset.daily === c.daily))
  $('#weekly').textContent = c.weekly
  $('[data-weekly="-1"]').disabled = c.weekly <= 1
  $('[data-weekly="1"]').disabled = c.weekly >= d.limits.weekly
  const [from,to] = [c.start,c.end].map(minutes)
  for (const [id,value] of [['#start',from],['#end',to]]) Object.assign($(id),{min:Math.min(420,from),max:Math.max(1140,to),value})
  drawWindow(from,to)
  const [a,b] = c.preferred, starts = []
  for (let m = from; m+10 <= to; m += 10) starts.push(clock(m))
  if (!starts.includes(a)) starts.push(a)
  put('#preferred',starts.sort().map(t => '<option value="'+t+'"'+(t === a ? ' selected' : '')+'>'+t+' en '+(t === a ? b : clock(minutes(t)+10))+'</option>').join(''))
}
function drawWindow(from,to) {
  const {min,max} = $('#start'), at = m => (m-min)/(max-min)
  $('#window').textContent = clock(from)+' en '+clock(to)+' uur'
  $('.range').style.setProperty('--from',at(from))
  $('.range').style.setProperty('--to',at(to))
}

function renderChecks() {
  const last = d.state.success, tried = d.runs.filter(r => r.status !== 'bezig'), good = tried.filter(r => r.status === 'ok').length
  $('#count').textContent = d.count
  $('#success').textContent = tried.length ? Math.round(good/tried.length*100)+'%' : '—'
  const active = last && d.due, part = active ? Math.min(.96,Math.max(.04,(now()-last)/(d.due-last))) : 0
  const spot = (f,r) => (120-r*Math.cos(Math.PI*f)).toFixed(1)+' '+(116-r*Math.sin(Math.PI*f)).toFixed(1)
  const arc = (a,b,r) => 'M'+spot(a,r)+'A'+r+' '+r+' 0 0 1 '+spot(b,r)
  const left = Math.max(0,Math.round((d.due-now())/60))
  put('#gauge','<svg viewBox="0 0 240 122" role="img" aria-label="'+(active ? 'Volgende controle over '+left+' minuten' : 'Geen controle gepland')+'">'
    +'<path class="track" d="'+arc(0,1,104)+'"/>'
    +(!active ? '' : '<path class="gone" d="'+arc(0,Math.max(.01,part-.025),104)+'"/><path class="needle" d="M'+spot(part,94)+'L'+spot(part,114)+'"/>')
    +'</svg><div class="times"><div><strong>'+(last ? hour(last) : '—')+'</strong><span>laatst gekeken</span></div><div><strong>'+(d.due ? hour(d.due) : '—')+'</strong><span>volgende keer</span></div></div>')
}

function renderMoments() {
  $$('[data-by]').forEach(e => e.setAttribute('aria-pressed',e.dataset.by === by))
  const known = d.periods.filter(p => !p.cut)
  const hourOf = t => +new Date(t*1000).toLocaleTimeString('en-GB',{timeZone:ZONE,hour:'2-digit'})
  const names = by === 'part' ? PARTS : DAYS.map(n => [n.slice(0,2),''])
  const counts = names.map((_,i) => known.filter(p => (by === 'part' ? Math.floor(hourOf(p.first)/6) : weekday(dateOf(p.first))-1) === i).length)
  const top = Math.max(1,...counts)
  $('#bars').className = by
  put('#bars',names.map(([name,note],i) => '<div><span class="column"><strong>'+counts[i]+'</strong><i data-h="'+Math.round(counts[i]/top*100)+'"></i></span><span>'+name+'</span>'+(note ? '<small>'+note+'</small>' : '')+'</div>').join(''))
  const m = Math.round(d.median || 0)
  $('#visible').textContent = !known.length ? 'We hebben nog niets zien vrijkomen.'
    : d.closed && m < 60 ? 'Wat vrijkomt, is meestal binnen het uur weer weg.'
    : d.closed ? 'Wat vrijkomt, is meestal na ongeveer '+(m < 90 ? m+' minuten' : (m/60).toLocaleString('nl-BE',{maximumFractionDigits:1})+' uur')+' weer weg.'
    : 'Zo vaak kwam er al iets vrij.'
}

function renderBookings() {
  const list = booked()
  put('#booked',list.length ? '<ul>'+list.map(s => '<li><strong>'+words(dayOf(s),{weekday:'short',day:'numeric',month:'short',year:year(dayOf(s))})+', '+timeOf(s)+'</strong><a href="calendar.ics?slot='+encodeURIComponent(s)+'" aria-label="'+s.replace('T',' ')+' in uw agenda zetten">In agenda</a><button class="quiet" data-remove="'+s+'" aria-label="'+s.replace('T',' ')+' verwijderen">Verwijder</button></li>').join('')+'</ul>'+(list.length > 1 ? '<a href="calendar.ics">Alles in uw agenda zetten</a>' : '')
    : '<p>U hebt nog geen afspraken geboekt.</p>')
}

function renderRecords() {
  put('#periods',(d.closed ? '<p>We kijken één keer per uur. Wat weg is, heeft meestal iemand anders geboekt.</p>' : '')+table(['Afspraak','Kwam vrij','Laatst gezien','Weg sinds'],
    d.periods.map(p => [moment(p.slot),p.cut ? 'Vroeger' : moment(p.first),moment(p.last),p.gone ? moment(p.gone) : 'Nog niet']),'Nog geen vrije tijden gezien.'))
  put('#log',table(['Tijd','Resultaat','Duur','Vrij','Past','Stappen'],
    d.runs.map(r => [moment(r.at),esc(r.status),r.seconds === undefined ? '—' : r.seconds+' s',r.full ? 'Volboekt' : r.observed?.length ?? '—',r.matches?.length ?? '—',(r.trace || []).map(esc).join('<br>') || '—']),'Nog geen controles.'))
}

document.onclick = async e => {
  if (e.target.closest('[data-go]')) return setTimeout(() => { asking = true; renderDay(free()) },300)
  const b = e.target.closest('button')
  if (!b || !d && b.id !== 'logout') return
  const x = b.dataset, a = d?.config.alerts || {}
  if (b.id === 'logout') {
    await fetch('logout',{method:'POST',headers:{'Content-Type':'application/json','X-DIV':'1'},body:'{}'})
    return location.reload()
  }
  if (x.month) { month = x.month; asking = false; chosen = [...free().filter(fits),...free(),...booked()].map(dayOf).find(day => day.startsWith(month)) || chosen; renderCalendar(free()); renderDay(free()) }
  if (x.day) { chosen = x.day; asking = false; renderCalendar(free()); renderDay(free()) }
  if (x.book) change(() => ({action:'add',slot:x.book}),'Staat bij uw geboekte afspraken')
  if (x.done !== undefined) { asking = false; renderDay(free()) }
  if (x.remove && confirm('Deze afspraak uit de lijst halen? Bij DIV blijft ze gewoon staan.')) change(() => ({action:'remove',slot:x.remove}),'Uit de lijst gehaald')
  if (b.id === 'alerts') { help = a.on ? '' : 'alerts'; change(c => ({action:'alerts',on:!c.alerts?.on})) }
  if (b.id === 'auto') { help = d.config.auto ? '' : 'auto'; change(c => ({action:'auto',on:!c.auto})) }
  if (x.trial !== undefined) change(() => ({action:'alerts',on:true}),'Het proefbericht komt eraan')
  if (x.close !== undefined) { help = ''; renderSwitches() }
  if (b.id.startsWith('kind-')) { kind = b.id.slice(5); renderConditions() }
  if (x.weekday) {
    const n = +x.weekday, other = kind === 'days' ? 'reserve' : 'days'
    const next = d.config[kind].includes(n) ? d.config[kind].filter(v => v !== n) : [...d.config[kind],n].sort()
    const rest = d.config[other].filter(v => v !== n)
    if (!(kind === 'days' ? next : rest).length) return toast('Kies minstens één dag waarop u het liefst een afspraak wilt.',true)
    settings(() => ({[kind]:next,[other]:rest}))
  }
  if (x.daily) settings(() => ({daily:+x.daily}))
  if (x.weekly) settings(c => ({weekly:Math.min(d.limits.weekly,Math.max(1,c.weekly+ +x.weekly))}))
  if (x.by) { by = x.by; renderMoments() }
}
document.onsubmit = e => {
  e.preventDefault()
  const slot = e.target.slot.value
  change(() => ({action:'add',slot}),'Staat bij uw geboekte afspraken')
  e.target.reset()
}
// Keep ten minutes between the handles, and the wanted pair between them.
const picked = moved => {
  let from = +$('#start').value, to = +$('#end').value
  if (to-from < 10) moved === 'start' ? from = to-10 : to = from+10
  return [from,to]
}
for (const id of ['start','end']) {
  $('#'+id).oninput = () => drawWindow(...picked(id))
  $('#'+id).onchange = () => {
    const [from,to] = picked(id)
    settings(c => {
      const a = minutes(c.preferred[0]), b = minutes(c.preferred[1]), start = Math.min(to-10,Math.max(from,a))
      return {start:clock(from),end:clock(to),preferred:a >= from && b <= to ? c.preferred : [clock(start),clock(start+10)]}
    })
  }
}
$('#preferred').onchange = e => { const t = e.target.value; settings(() => ({preferred:[t,clock(minutes(t)+10)]})) }
setInterval(() => { if (d) renderChecks() },20000)
setInterval(() => { if (!document.hidden) queue = queue.then(load) },60000)
load()
