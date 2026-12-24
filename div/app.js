const $ = q => document.querySelector(q), $$ = q => [...document.querySelectorAll(q)]
const esc = x => String(x).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const ZONE = 'Europe/Brussels', HORIZON = 63
const DAYS = ['maandag','dinsdag','woensdag','donderdag','vrijdag','zaterdag','zondag']
const PARTS = [['Nacht','0–6 u'],['Ochtend','6–12 u'],['Middag','12–18 u'],['Avond','18–24 u']]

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

let d, month, chosen, kind = 'days', by = 'part', help = '', queue = Promise.resolve(), hush

const free = () => (d.state.observed || []).filter(s => Date.parse(s)/1000 > now())
const booked = () => d.config.bookings || []
const fits = s => d.choices.includes(s)
const isBooked = s => booked().includes(s.slice(0,16))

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
  } catch { toast('Laden mislukt. Controleer je verbinding.', true) }
}

// One change at a time, each built on the newest settings.
function change(make, done='Opgeslagen') {
  queue = queue.then(async () => {
    try {
      const res = await fetch('api',{method:'POST',headers:{'Content-Type':'application/json','X-DIV':'1'},body:JSON.stringify({...make(d.config),revision:d.config.revision || 0})})
      if (res.ok) toast(done)
      else toast(res.status === 409 ? 'Intussen elders gewijzigd. Probeer opnieuw.' : 'Dat kan niet. Kijk je dagen en uren na.', true)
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
  month ||= (chosen || today()).slice(0,7)
  renderStatus(slots, wanted)
  renderCalendar(slots)
  renderDay(slots)
  renderSwitches()
  renderConditions()
  renderChecks()
  renderMoments()
  renderBookings()
  renderRecords()
}

function renderStatus(slots, wanted) {
  const s = d.state, seen = s.success, n = slots.length, w = wanted.length
  $('#headline').textContent = !seen ? 'Nog niet gekeken'
    : w ? w+(w === 1 ? ' tijd past' : ' tijden passen')+' voor jou'
    : n ? n+(n === 1 ? ' afspraak vrij' : ' afspraken vrij')
    : 'Geen afspraken vrij'
  $('#summary').textContent = !seen ? 'De eerste controle moet nog gebeuren.'
    : [w && n > w ? n+' vrij in totaal.' : n && !w ? 'Geen enkele past bij je voorwaarden.' : '', 'Gekeken '+when(seen)+'.', d.due ? 'Volgende keer '+when(d.due)+'.' : ''].filter(Boolean).join(' ')
  const failed = s.status && s.status !== 'ok'
  const warning = s.blocked ? 'De site weigerde de toegang. De monitor staat stil tot je hem zelf hervat.'
    : failed ? 'De laatste controle is mislukt.'+(seen ? ' Je ziet het vorige resultaat.' : '')
    : !d.due ? 'De automatische controle staat uit.'
    : seen && now()-seen > 7200 ? 'Dit resultaat is ouder dan twee uur.' : ''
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
    return '<button data-month="'+m+'" aria-pressed="'+(m === month)+'">'+words(m+'-01',{month:'long',year:year(m+'-01')})+(n ? '<b aria-label="'+n+' vrij">'+n+'</b>' : '')+'</button>'
  }).join(''))

  const tabs = $('#months'), tab = $('#months [aria-pressed=true]')
  tabs.scrollLeft = tab.offsetLeft-tabs.offsetLeft-(tabs.clientWidth-tab.offsetWidth)/2

  const covered = day => day >= start && weekday(day) < 6 && (d.state.full ? day <= end : (d.state.coverage || []).includes(day))
  const likes = d.config.preferred.map(minutes)
  const distance = s => Math.min(...likes.map(m => Math.abs(m-minutes(timeOf(s)))))
  let html = DAYS.map(n => '<span class="head">'+n.slice(0,2)+'</span>').join(''), full = false
  for (let i=1; i<weekday(month+'-01'); i++) html += '<span></span>'
  for (let day = month+'-01'; day.startsWith(month); day = plus(day,1)) {
    const list = dates[day] || [], mine = own[day] || [], good = list.filter(fits).length, number = '<span class="number">'+(+day.slice(8))+'</span>'
    const mark = mine.length ? '<span class="mark">✓</span>' : ''
    if (!list.length && !mine.length) {
      full ||= covered(day)
      html += '<span class="cell'+(day < start ? ' past' : day === start ? ' today' : '')+(covered(day) ? ' none' : '')+'">'+number+'</span>'
      continue
    }
    // Six bars fit: those nearest to the wanted time. Taller is nearer.
    const shown = [...list].sort((a,b) => fits(b)-fits(a) || distance(a)-distance(b)).slice(0,6).sort()
    const label = long(day)+': '+(list.length ? list.length+' vrij, '+good+(good === 1 ? ' past' : ' passen') : '')+(mine.length ? (list.length ? ', ' : '')+mine.length+' geboekt' : '')
    html += '<button class="cell free" data-day="'+day+'" aria-pressed="'+(day === chosen)+'" aria-label="'+label+'">'+number+(list.length ? '<span class="amount">'+list.length+'</span>' : '')+mark
      +'<span class="bars">'+shown.map(s => '<i class="'+(fits(s) ? 'fit' : '')+'" data-h="'+Math.round(100-Math.min(70,distance(s)/3))+'"></i>').join('')+'</span></button>'
  }
  put('#calendar',html)
  put('#legend',slots.length ? '<span><i class="fit"></i>past bij jou</span><span><i></i>andere vrije tijd</span>' : full ? '<span><i class="none"></i>bekeken, niets vrij</span>' : '')
}

function renderDay(slots) {
  const site = '<a class="go" href="'+esc(d.url)+'" target="_blank" rel="noopener noreferrer">'
  if (!chosen) {
    put('#day','<p class="nothing">'+(d.config.alerts?.on ? 'Je krijgt een melding zodra er iets vrijkomt.' : 'Zet de melding aan, dan hoor je het zodra er iets vrijkomt.')+'</p>'+site+'Zelf kijken bij DIV</a>')
    return
  }
  const open = slots.filter(s => dayOf(s) === chosen && !isBooked(s)), mine = booked().filter(s => dayOf(s) === chosen)
  put('#day','<h2>'+long(chosen)+'</h2><ul>'
    +mine.map(s => '<li class="own"><strong>'+timeOf(s)+'</strong><span>Geboekt</span></li>').join('')
    +open.map(s => '<li class="'+(fits(s) ? 'fit' : '')+'"><strong>'+timeOf(s)+'</strong>'+(fits(s) ? '<span>past</span>' : '')+'<button class="quiet" data-book="'+s.slice(0,16)+'" aria-label="'+timeOf(s)+' heb ik geboekt">Geboekt?</button></li>').join('')
    +'</ul>'+(open.length ? site+'Boeken bij DIV</a>' : ''))
}

function renderSwitches() {
  const a = d.config.alerts || {}, auto = !!d.config.auto
  const set = (id,on,text) => { $(id).setAttribute('aria-checked',on); $(id+' small').textContent = text }
  set('#alerts',!!a.on,a.on ? 'Aan, bij elke vrije tijd' : 'Uit')
  set('#auto',auto,auto ? 'In voorbereiding, boekt nog niet' : 'Uit, boekt nog niet')
  const text = {
    alerts:a.on && '<h2>Zo krijg je de meldingen</h2><ol><li>Installeer de gratis app <strong>ntfy</strong> uit de App Store of Play Store.</li><li>Tik in de app op + en vul deze naam in:<br><code>'+esc(a.topic)+'</code></li></ol><p>Wie deze naam kent, kan meelezen. Er staan alleen vrije tijden in.</p><button data-trial>Stuur proefmelding</button> ',
    auto:auto && '<h2>Automatisch boeken werkt nog niet</h2><p>'+(d.form
      ? 'Het formulier van DIV is bekeken '+when(Date.parse(d.form.at)/1000)+'. '+(d.form.captcha ? 'Er zit een CAPTCHA op, dus automatisch boeken kan niet. ' : '')+'Het vraagt: '+d.form.fields.map(f => esc(f.label || f.type)+(f.required ? ' (verplicht)' : '')).join(', ')+'.'
      : 'Bij de eerste vrije tijd opent de monitor één keer het formulier van DIV, om te zien wat het vraagt. Er wordt niets ingevuld of verstuurd. Die ene tijd kan daardoor even bezet lijken voor anderen.')+'</p><p>Later boekt dit alleen tijden die bij je voorwaarden passen.</p>',
  }[help]
  $('#help').hidden = !text
  put('#help',text ? text+'<button class="quiet" data-close>Sluiten</button>' : '')
}

function renderConditions() {
  const c = d.config
  for (const k of ['days','reserve']) $('#kind-'+k).setAttribute('aria-pressed',kind === k)
  $('#weekdays').setAttribute('aria-label',kind === 'days' ? 'Voorkeursdagen' : 'Reservedagen')
  put('#weekdays',DAYS.map((n,i) => '<button data-weekday="'+(i+1)+'" aria-pressed="'+c[kind].includes(i+1)+'" aria-label="'+n+'">'+n.slice(0,2)+'</button>').join(''))
  $('#kind-note').textContent = kind === 'days' ? 'Deze dagen krijgen voorrang.' : c.reserve.length ? 'Alleen als er op je voorkeursdagen te weinig vrij is.' : 'Geen reservedagen. Tik een dag aan om er een te kiezen.'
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
  $('#window').textContent = clock(from)+' – '+clock(to)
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
    +'<path class="track" d="'+arc(0,1,96)+'"/>'
    +(active ? '<path class="gone" d="'+arc(0,Math.max(.01,part-.025),104)+'"/><path class="todo" d="'+arc(Math.min(.99,part+.025),1,104)+'"/><path class="needle" d="M'+spot(part,94)+'L'+spot(part,112)+'"/>' : '<path class="idle" d="'+arc(0,1,104)+'"/>')
    +'</svg><div class="times"><div><strong class="warm">'+(last ? hour(last) : '—')+'</strong><span>Laatste</span></div><div><strong class="cool">'+(d.due ? hour(d.due) : '—')+'</strong><span>Volgende</span></div></div>')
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
  $('#visible').textContent = !known.length ? 'Nog geen vrije tijden gezien.'
    : d.closed && m < 60 ? 'Een vrije tijd is meestal binnen het uur weer weg.'
    : d.closed ? 'Een vrije tijd blijft meestal zo\'n '+(m < 90 ? m+' minuten' : (m/60).toLocaleString('nl-BE',{maximumFractionDigits:1})+' uur')+' staan.'
    : 'Aantal keer dat er een tijd vrijkwam.'
}

function renderBookings() {
  const list = booked()
  put('#booked',list.length ? '<ul>'+list.map(s => '<li><strong>'+words(dayOf(s),{weekday:'short',day:'numeric',month:'short',year:year(dayOf(s))})+', '+timeOf(s)+'</strong><a href="calendar.ics?slot='+encodeURIComponent(s)+'" aria-label="'+s.replace('T',' ')+' in je agenda zetten">Agenda</a><button class="quiet" data-remove="'+s+'" aria-label="'+s.replace('T',' ')+' verwijderen">Verwijder</button></li>').join('')+'</ul>'+(list.length > 1 ? '<a href="calendar.ics">Alles in je agenda</a>' : '')
    : '<p>Nog geen. Tik bij een vrije tijd op “Geboekt?” als je die bij DIV hebt vastgelegd.</p>')
}

function renderRecords() {
  put('#periods',(d.closed ? '<p>Verdwenen betekent niet altijd geboekt. Er wordt één keer per uur gekeken.</p>' : '')+table(['Afspraak','Eerst gezien','Laatst gezien','Weg sinds'],
    d.periods.map(p => [moment(p.slot),p.cut ? 'Vroeger' : moment(p.first),moment(p.last),p.gone ? moment(p.gone) : 'Nog niet']),'Nog geen vrije tijden gezien.'))
  put('#log',table(['Tijd','Resultaat','Duur','Vrij','Past','Stappen'],
    d.runs.map(r => [moment(r.at),esc(r.status),r.seconds === undefined ? '—' : r.seconds+' s',r.full ? 'Volboekt' : r.observed?.length ?? '—',r.matches?.length ?? '—',(r.trace || []).map(esc).join('<br>') || '—']),'Nog geen controles.'))
}

document.onclick = async e => {
  const b = e.target.closest('button')
  if (!b || !d && b.id !== 'logout') return
  const x = b.dataset, a = d?.config.alerts || {}
  if (b.id === 'logout') {
    await fetch('logout',{method:'POST',headers:{'Content-Type':'application/json','X-DIV':'1'},body:'{}'})
    return location.reload()
  }
  if (x.month) { month = x.month; chosen = [...free().filter(fits),...free(),...booked()].map(dayOf).find(day => day.startsWith(month)) || chosen; renderCalendar(free()); renderDay(free()) }
  if (x.day) { chosen = x.day; renderCalendar(free()); renderDay(free()) }
  if (x.book) change(() => ({action:'add',slot:x.book}),'Genoteerd bij je boekingen')
  if (x.remove && confirm('Deze boeking hier verwijderen? Bij DIV blijft ze staan.')) change(() => ({action:'remove',slot:x.remove}),'Verwijderd')
  if (b.id === 'alerts') { help = a.on ? '' : 'alerts'; change(c => ({action:'alerts',on:!c.alerts?.on})) }
  if (b.id === 'auto') { help = d.config.auto ? '' : 'auto'; change(c => ({action:'auto',on:!c.auto})) }
  if (x.trial !== undefined) change(() => ({action:'alerts',on:true}),'Proefmelding aangevraagd')
  if (x.close !== undefined) { help = ''; renderSwitches() }
  if (b.id.startsWith('kind-')) { kind = b.id.slice(5); renderConditions() }
  if (x.weekday) {
    const n = +x.weekday, other = kind === 'days' ? 'reserve' : 'days'
    const next = d.config[kind].includes(n) ? d.config[kind].filter(v => v !== n) : [...d.config[kind],n].sort()
    const rest = d.config[other].filter(v => v !== n)
    if (!(kind === 'days' ? next : rest).length) return toast('Kies minstens één voorkeursdag.',true)
    settings(() => ({[kind]:next,[other]:rest}))
  }
  if (x.daily) settings(() => ({daily:+x.daily}))
  if (x.weekly) settings(c => ({weekly:Math.min(d.limits.weekly,Math.max(1,c.weekly+ +x.weekly))}))
  if (x.by) { by = x.by; renderMoments() }
}
document.onsubmit = e => {
  e.preventDefault()
  const slot = e.target.slot.value
  change(() => ({action:'add',slot}),'Genoteerd bij je boekingen')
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
