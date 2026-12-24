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
const table = (heads,rows,empty) => rows.length ? '<div class="scroll"><table><thead><tr>'+heads.map(h => '<th>'+h+'</th>').join('')+'</tr></thead><tbody>'+rows.map(r => '<tr>'+r.map(v => '<td>'+v+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>' : '<p>'+empty+'</p>'

let d, month, chosen, view, kind = 'days', by = 'part', help = '', queue = Promise.resolve(), hush

const free = () => (d.state.observed || []).filter(s => Date.parse(s)/1000 > now() && !isBooked(s))
const booked = () => d.config.bookings || []
const fits = s => d.choices.includes(s)
const isBooked = s => booked().includes(s.slice(0,16))
const upcoming = () => booked().filter(s => dayOf(s) >= today())
const count = (n,one,more) => n+' '+(n === 1 ? one : more)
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

// The times the calendar shows now, the most useful first.
const shown = () => view === 'own' ? upcoming() : [...free().filter(fits),...free(),...upcoming()]

function render() {
  const slots = free(), wanted = slots.filter(fits)
  // Open on what there is to see; after that the choice is the user's.
  view ||= slots.length || !upcoming().length ? 'free' : 'own'
  document.body.classList.toggle('booked',view === 'own')
  $$('[data-view]').forEach(e => e.setAttribute('aria-pressed',e.dataset.view === view))
  const all = shown().map(dayOf)
  if (!all.includes(chosen)) chosen = all[0]
  month ||= (chosen || today()).slice(0,7)
  $('#site').href = d.url
  renderHeadline(slots, wanted)
  renderCalendar(slots)
  renderDay(slots)
  renderSwitches()
  renderConditions()
  renderChecks()
  renderMoments()
  renderRecords()
}

function renderHeadline(slots, wanted) {
  const s = d.state, seen = s.success, n = slots.length, w = wanted.length
  // Without a recent look at DIV, never say that nothing is free.
  $('#headline').textContent = s.blocked || seen && now()-seen > 7200 ? 'Kijken bij DIV lukt nu niet'
    : !seen ? 'Nog niet gekeken bij DIV'
    : view === 'own' && n ? (upcoming().length ? count(upcoming().length,'afspraak','afspraken')+' geboekt' : 'Nog niets geboekt')
    : w ? count(w,'nieuwe afspraak past','nieuwe afspraken passen')+' bij u'
    : n ? count(n,'nieuwe afspraak','nieuwe afspraken')+' vrij'
    : 'Geen nieuwe afspraken vrij'
}

function renderCalendar(slots) {
  const start = today(), end = plus(start,HORIZON), dates = {}, own = {}
  for (const s of slots) (dates[dayOf(s)] ||= []).push(s)
  for (const s of booked()) (own[dayOf(s)] ||= []).push(s)
  const months = new Set([month])
  for (let day = start; day <= end; day = plus(day,1)) months.add(day.slice(0,7))
  for (const day of [...Object.keys(dates),...Object.keys(own)]) if (day >= start) months.add(day.slice(0,7))
  put('#months',[...months].sort().map(m => {
    const open = slots.filter(s => s.startsWith(m))
    const types = [upcoming().some(s => s.startsWith(m)) && 'own',open.some(fits) && 'fit',!open.every(fits) && 'other'].filter(Boolean)
    return '<button data-month="'+m+'" aria-pressed="'+(m === month)+'">'+words(m+'-01',{month:'long',year:year(m+'-01')})+types.map(t => '<i class="'+t+'"></i>').join('')+'</button>'
  }).join(''))
  const tabs = $('#months'), tab = $('#months [aria-pressed=true]')
  tabs.scrollLeft = tab.offsetLeft-tabs.offsetLeft-(tabs.clientWidth-tab.offsetWidth)/2

  let html = DAYS.map(n => '<span class="head">'+n.slice(0,2)+'</span>').join('')
  for (let i=1; i<weekday(month+'-01'); i++) html += '<span></span>'
  for (let day = month+'-01'; day.startsWith(month); day = plus(day,1)) {
    const list = dates[day] || [], mine = (own[day] || []).length, good = list.filter(fits).length, rest = list.length-good
    if (!list.length && !mine) {
      html += '<span class="cell'+(day < start ? ' past' : day === start ? ' today' : '')+'">'+(+day.slice(8))+'</span>'
      continue
    }
    // A block for each kind, with how many there are: one day can hold all three.
    const block = (type,n) => n ? '<i class="'+type+'">'+n+'</i>' : ''
    const label = [mine && mine+' geboekt',good && good+(good === 1 ? ' past' : ' passen')+' bij u',rest && rest+(rest === 1 ? ' past' : ' passen')+' niet'].filter(Boolean).join(', ')
    html += '<button class="cell busy'+(mine ? ' mine' : '')+'" data-day="'+day+'" aria-pressed="'+(day === chosen)+'" aria-label="'+long(day)+': '+label+'"><b>'+(+day.slice(8))+'</b>'
      +'<span class="blocks">'+block('own',mine)+block('fit',good)+block('other',rest)+'</span></button>'
  }
  put('#calendar',html)
  for (const b of $$('.busy')) b.disabled = view === 'own' && !b.matches('.mine')
}

function renderDay(slots) {
  $('#day').hidden = !chosen
  if (!chosen) return
  const row = (s,type,text) => '<li class="'+type+'"><strong>'+timeOf(s)+'</strong><span>'+text+'</span></li>'
  put('#day','<h2>'+long(chosen)+'</h2><ul>'
    +booked().filter(s => dayOf(s) === chosen).map(s => row(s,'own','geboekt')).join('')
    +(view === 'own' ? [] : slots).filter(s => dayOf(s) === chosen).map(s => fits(s) ? row(s,'fit','past') : row(s,'other','past niet')).join('')+'</ul>')
}

function renderSwitches() {
  const a = d.config.alerts || {}
  $('#alerts').setAttribute('aria-checked',!!a.on)
  $('#auto').setAttribute('aria-checked',!!d.config.auto)
  const text = {
    alerts:a.on && '<ol><li>Zet de gratis app <strong>ntfy</strong> op uw telefoon.</li><li>Tik daar op + en vul deze geheime naam in:<code>'+esc(a.topic)+'</code></li></ol><button data-trial>Stuur een proefbericht</button> ',
    auto:d.config.auto && '<p>Automatisch boeken werkt nog niet. '+(!d.form ? 'Zodra er iets vrij is, openen we één keer het formulier van DIV om te zien wat het vraagt. Er wordt niets verstuurd.' : d.form.captcha ? 'DIV controleert of een mens het formulier invult.' : 'Het formulier van DIV is al bekeken.')+'</p>',
  }[help]
  $('#help').hidden = !text
  put('#help',text ? text+'<button class="quiet" data-close>Sluiten</button>' : '')
}

function renderConditions() {
  const c = d.config
  for (const k of ['days','reserve']) $('#kind-'+k).setAttribute('aria-pressed',kind === k)
  $('#weekdays').setAttribute('aria-label',kind === 'days' ? 'Liefst op' : 'Desnoods op')
  put('#weekdays',DAYS.map((n,i) => '<button data-weekday="'+(i+1)+'" aria-pressed="'+c[kind].includes(i+1)+'" aria-label="'+n+'">'+n.slice(0,2)+'</button>').join(''))
  for (const k of ['daily','weekly']) {
    $('#'+k).textContent = c[k]
    $('[data-'+k+'="-1"]').disabled = c[k] <= 1
    $('[data-'+k+'="1"]').disabled = c[k] >= d.limits[k]
  }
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
  $('#window').textContent = clock(from)+' en '+clock(to)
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
    +'<path d="'+arc(0,1,104)+'"/>'
    +(!active ? '' : '<path class="gone" d="'+arc(0,part,104)+'"/>')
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
}

function renderRecords() {
  put('#records',table(['Tijd','Resultaat','Duur','Vrij','Past','Stappen'],
    d.runs.map(r => [moment(r.at),esc(r.status),r.seconds === undefined ? '—' : r.seconds+' s',r.full ? 'Volboekt' : r.observed?.length ?? '—',r.matches?.length ?? '—',(r.trace || []).map(esc).join('<br>') || '—']),'Nog geen controles.')
    +table(['Vrije tijd','Kwam vrij','Laatst gezien','Weg sinds'],
    d.periods.map(p => [moment(p.slot),p.cut ? 'Vroeger' : moment(p.first),moment(p.last),p.gone ? moment(p.gone) : 'Nog niet']),'Nog geen vrije tijden gezien.')
    +(d.form ? '<p>Formulier van DIV: '+d.form.fields.map(f => esc(f.label || f.type)+(f.required ? ' (verplicht)' : '')).join(', ')+'</p>' : ''))
}

document.onclick = async e => {
  const b = e.target.closest('button')
  if (!b || !d && b.id !== 'logout') return
  const x = b.dataset, a = d?.config.alerts || {}
  if (b.id === 'logout') {
    await fetch('logout',{method:'POST',headers:{'Content-Type':'application/json','X-DIV':'1'},body:'{}'})
    return location.reload()
  }
  if (x.month) { month = x.month; chosen = shown().map(dayOf).find(day => day.startsWith(month)) || chosen; renderCalendar(free()); renderDay(free()) }
  if (x.view && x.view !== view) { view = x.view; chosen = shown().map(dayOf).find(day => day.startsWith(month)) || shown().map(dayOf)[0]; month = (chosen || month).slice(0,7); render() }
  if (x.day) { chosen = x.day; renderCalendar(free()); renderDay(free()) }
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
  for (const k of ['daily','weekly']) if (x[k]) settings(c => ({[k]:Math.min(d.limits[k],Math.max(1,c[k]+ +x[k]))}))
  if (x.by) { by = x.by; renderMoments() }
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
