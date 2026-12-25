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
const brief = t => inZone(t,{day:'numeric',month:'short'}).replace('.','')+' '+hour(t)
const now = () => Date.now()/1000
const today = () => dateOf(now())
const seen = text => '<a class="say-seen" href="#checks">'+text+'</a>'
const when = t => (dateOf(t) === today() ? '' : inZone(t,{weekday:'long'})+' ')+'om '+seen(hour(t))

let d, month, chosen, view = 'free', kind = 'days', by = 'part', help = '', queue = Promise.resolve(), hush, asking, opened, hit, whole, moving, ordering, resend, picks = []

const free = () => (d.state.observed || []).filter(s => Date.parse(s)/1000 > now() && !isBooked(s))
const booked = () => d.config.bookings || []
// Appointments that were open but are taken by now, for days still to come.
const gone = () => {
  const open = d.state.observed || [], list = d.periods.filter(p => p.gone && Date.parse(p.slot)/1000 > now() && !open.includes(p.slot) && !isBooked(p.slot))
  return [...new Set(list.map(p => p.slot))].sort()
}
const fits = s => d.choices.includes(s)
const isBooked = s => booked().includes(s.slice(0,16))
// A booking is written without the zone of the appointment.
const periodOf = s => d.periods.find(p => p.slot.slice(0,16) === s.slice(0,16))
const upcoming = () => booked().filter(s => dayOf(s) >= today()).sort()
// The green plus puts bookings in the owner's own calendar.
const adding = n => (n === 1 ? 'Deze afspraak' : 'Deze '+n+' afspraken')+' in uw agenda zetten'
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
  return true
}
// The same pace as --slow in the style sheet.
const move = (e,frames,options) => e.animate(frames,{duration:600,easing:'cubic-bezier(.4,0,.2,1)',...options,...matchMedia('(prefers-reduced-motion:reduce)').matches && {duration:0,delay:0}})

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
function change(make, done='Opgeslagen', then) {
  queue = queue.then(async () => {
    try {
      const res = await fetch('api',{method:'POST',headers:{'Content-Type':'application/json','X-DIV':'1'},body:JSON.stringify({...make(d.config),revision:d.config.revision || 0})})
      if (res.ok) { toast(done); then?.() }
      else toast(res.status === 409 ? 'Er was net iets veranderd. Probeer het nog eens.' : 'Dat kan niet. Kijk na wat u invulde.', true)
      await load()
    } catch { toast('Geen verbinding. Er is niets opgeslagen.', true) }
  })
}
const settings = make => change(c => {
  const {days,reserve,start,end,preferred,daily,weekly,looks} = c
  return {action:'settings',days,reserve,start,end,preferred,daily,weekly,looks,...make(c)}
})

// Book right away, and go and see it in green.
async function book(slots) {
  if (ordering) return
  ordering = true
  try {
    const res = await fetch('api',{method:'POST',headers:{'Content-Type':'application/json','X-DIV':'1'},body:JSON.stringify({action:'book',slots})})
    if (res.ok) {
      view = 'own'
      chosen = dayOf([...slots].sort()[0])
      month = chosen.slice(0,7)
      toast((await res.json()).note || 'Geboekt')
    } else toast('Dat lukte niet. De afspraak is misschien al weg.',true)
    await load()
  } catch { toast('Geen verbinding. Kijk straks na of het geboekt is.',true) }
  ordering = false
}

// Possible once an hour, and not while DIV refuses or fails.
function lookButton() {
  const busy = asking || d.look === 'busy'
  return !busy && !d.look ? '' : '<button class="look" data-look'+(busy || d.look !== 'ready' ? ' disabled' : '')+'>'+(busy ? 'We kijken nu…' : d.look === 'wait' ? 'Gekeken om '+hour(d.state.asked) : 'Controleer nu')+'</button>'
}
// The blue words in the card lead to the place where one chooses how often is looked.
function toChecks() {
  const box = $('#checks')
  box.scrollIntoView()
  box.focus({preventScroll:true})
  box.classList.remove('flash')
  box.offsetWidth
  box.classList.add('flash')
}
// Ask for one look at DIV now, and follow it until the answer is there.
async function ask() {
  const before = d.state.checked
  asking = true
  render()
  try {
    const res = await fetch('api',{method:'POST',headers:{'Content-Type':'application/json','X-DIV':'1'},body:'{"action":"check"}'})
    if (!res.ok) throw Error()
    for (let i = 0; i < 60 && d.state.checked === before; i++) {
      await new Promise(done => setTimeout(done,2500))
      await load()
    }
    const s = d.state
    if (s.checked === before) toast('Dit duurt langer dan anders. Kijk straks nog eens.',true)
    else if (s.success !== d.runs[0].at) toast('Kijken bij DIV lukte niet. We proberen het vanzelf opnieuw.',true)
    else toast(free().length ? 'Er is iets beschikbaar!' : 'Net gekeken: nog niets beschikbaar')
  } catch { toast('Dat lukt nu niet. Probeer het straks nog eens.',true) }
  asking = false
  render()
}

// The times in focus now, the most useful first. The other kind stays in the calendar, faded.
const shown = () => view === 'own' ? upcoming() : [...free().filter(fits),...free()]
const taken = () => view === 'own' ? [] : gone()
const first = () => shown().map(dayOf)[0]

function render() {
  const slots = free(), wanted = slots.filter(fits)
  document.body.classList.toggle('booked',view === 'own')
  const none = !!d.state.success && !slots.length
  document.body.classList.toggle('none',none)
  // The bar of the phone with the time and the battery gets the colour of the page.
  $('[name=theme-color]').content = view === 'own' ? '#d3f0de' : none ? '#ffd6cf' : '#ffe6c8'
  $('#view').setAttribute('aria-checked',view === 'own')
  // Start on the first day there is something; later on nothing moves by itself.
  if (!month) chosen = first()
  else if (!shown().concat(taken()).some(s => dayOf(s) === chosen)) chosen = undefined
  month ||= (chosen || today()).slice(0,7)
  $('#site').href = d.url
  renderHeadline(slots, wanted)
  renderCalendar(slots)
  renderDay(slots)
  renderSwitches()
  renderConditions()
  renderChecks()
  renderMoments()
  renderLog()
  renderRecords()
  renderOptions()
}

function renderHeadline(slots, wanted) {
  const s = d.state, seen = s.success, n = slots.length, w = wanted.length
  // The telling words have the colour of their blocks in the calendar.
  const say = (type,text) => '<em class="say-'+type+'">'+text+'</em>', own = upcoming().length
  const some = n => n+(n === 1 ? ' afspraak ' : ' afspraken ')
  // Without a recent look at DIV, never say that nothing is free.
  const text = s.blocked || seen && now()-seen > 86400/d.config.looks+3600 ? 'Kijken bij DIV lukt nu niet'
    : !seen ? 'Nog niet gekeken bij DIV'
    : view === 'own' ? (own ? some(own)+say('own','geboekt') : 'Nog niets geboekt')
    : w ? some(w)+say('fit',w === 1 ? 'past bij u' : 'passen bij u')
    : n ? some(n)+say('other','beschikbaar')
    : say('none','Geen afspraken beschikbaar')
  // Safari on the iPhone cut off a title that grew to two lines; a new element is drawn whole.
  put('#headline','<span>'+text+'</span>')
  const plus = $('#add')
  plus.hidden = view !== 'own' || !text.includes('say-own')
  if (own) plus.href = 'agenda/vanaf-'+dayOf(upcoming()[0])+'.ics'
  plus.classList.toggle('long',own > 9 || innerWidth < 355)
  plus.title = adding(own)
  plus.setAttribute('aria-label',adding(own))
  // Books all that fits; what does not fit is only booked one by one.
  const all = $('#book')
  all.hidden = !d.booking || !text.includes('say-fit')
  all.dataset.book = wanted.join(' ')
  all.setAttribute('aria-label',w === 1 ? 'Boek deze afspraak' : 'Boek deze '+w+' afspraken')
  all.querySelector('span').textContent = w === 1 ? 'Boek deze' : 'Boek deze '+w
  // The hint below a plus stays until that plus was used once on this device.
  document.body.classList.toggle('hint',!plus.hidden && !localStorage.getItem('div-hint') || !all.hidden && !localStorage.getItem('div-hint-boek'))
}

function renderCalendar(slots) {
  const start = today(), end = plus(start,HORIZON), dates = {}, own = {}, away = {}
  for (const s of slots) (dates[dayOf(s)] ||= []).push(s)
  for (const s of booked()) (own[dayOf(s)] ||= []).push(s)
  for (const s of gone()) (away[dayOf(s)] ||= []).push(s)
  // Only when nothing is open, show how often was looked since the last booking: nothing was missed.
  const months = new Set([month]), looked = m => slots.length ? 0 : Object.entries(d.days).reduce((n,[day,k]) => n+(day.startsWith(m) ? k : 0),0)
  // Early in a month the looks of the last days are still worth a tab.
  const before = plus(start,-7).slice(0,7)
  if (looked(before)) months.add(before)
  for (let day = start; day <= end; day = plus(day,1)) months.add(day.slice(0,7))
  for (const day of [...Object.keys(dates),...Object.keys(own),...Object.keys(away)]) if (day >= start) months.add(day.slice(0,7))
  put('#months',[...months].sort().map(m => {
    const open = slots.filter(s => s.startsWith(m))
    const types = [upcoming().some(s => s.startsWith(m)) && 'own',open.some(fits) && 'fit',!open.every(fits) && 'other'].filter(Boolean)
    return '<button data-month="'+m+'" aria-pressed="'+(m === month)+'">'+words(m+'-01',{month:'long',year:year(m+'-01')})+types.map(t => '<i class="'+t+'"></i>').join('')+(looked(m) ? '<em class="seen" title="'+looked(m)+' keer gekeken">'+looked(m)+'</em>' : '')+'</button>'
  }).join(''))
  const tabs = $('#months'), tab = $('#months [aria-pressed=true]')
  tabs.scrollLeft = tab.offsetLeft-tabs.offsetLeft-(tabs.clientWidth-tab.offsetWidth)/2

  // Every month gets as many weeks as the longest one, so the calendar keeps its size.
  const lead = m => weekday(m+'-01')-1, length = m => new Date(Date.UTC(+m.slice(0,4),+m.slice(5),0)).getUTCDate()
  const cells = Math.max(...[...months].map(m => Math.ceil((lead(m)+length(m))/7)))*7
  let html = DAYS.map(n => '<span class="head">'+n.slice(0,2)+'</span>').join('')
  html += '<span class="cell fill"></span>'.repeat(lead(month))
  for (let day = month+'-01'; day.startsWith(month); day = plus(day,1)) {
    const list = dates[day] || [], mine = (own[day] || []).length, good = list.filter(fits).length, rest = list.length-good
    const lost = (away[day] || []).length
    const seen = !slots.length && d.days[day] ? '<em class="seen" title="'+d.days[day]+' keer gekeken">'+d.days[day]+'</em>' : ''
    if (!list.length && !mine && !lost) {
      html += '<span class="cell'+(day < start ? ' past' : day === start ? ' today' : '')+(seen && ' looked')+'">'+(+day.slice(8))+seen+'</span>'
      continue
    }
    // A block for each kind, with how many there are: one day can hold all three.
    const block = (type,n) => n ? '<i class="'+type+'">'+n+'</i>' : ''
    const label = [mine && mine+' geboekt',good && good+(good === 1 ? ' past' : ' passen')+' bij u',rest && rest+(rest === 1 ? ' past' : ' passen')+' niet',lost && lost+' al weg'].filter(Boolean).join(', ')
    html += '<button class="cell busy" data-day="'+day+'" aria-label="'+long(day)+': '+label+'"><b>'+(+day.slice(8))+'</b>'
      +'<span class="blocks'+(mine && good && rest && lost ? ' four' : '')+'">'+block('own',mine)+block('fit',good)+block('other',rest)+block('gone',lost)+'</span>'+seen+'</button>'
  }
  html += '<span class="cell fill"></span>'.repeat(cells-lead(month)-length(month))
  put('#calendar',html)
  const days = new Set(shown().concat(taken()).map(dayOf))
  // Set on the days that are already there, so they fade along with the switch.
  for (const b of $$('.busy')) {
    b.classList.toggle('dim',!days.has(b.dataset.day))
    b.setAttribute('aria-pressed',b.dataset.day === chosen)
  }
}

function renderDay(slots) {
  const card = $('#day'), before = card.offsetHeight
  // Nothing in this month: a low card that leads back to the first day that has something.
  const jump = !chosen && first() && '<button class="jump" data-first>Naar de eerste '+(view === 'own' ? 'geboekte' : 'beschikbare')+' dag</button>'
  // Nothing open: when is the next look, and how often was looked since the last booking.
  const looked = Object.values(d.days).reduce((n,k) => n+k,0)
  const none = view === 'own' ? '<p>Niets geboekt</p>'
    : (d.due ? '<p>Volgende controle '+when(d.due)+'</p>' : '')
    +(looked ? '<p>'+seen(looked+' keer gekeken')+(d.config.orders?.length ? ' sinds vorige boeking' : '')+'</p>' : '')
    +(lookButton() || !d.due && !looked && d.state.success && '<p>Niets beschikbaar</p>' || '')
  card.className = chosen ? '' : jump ? 'empty low' : 'empty'
  card.hidden = !chosen && !jump && !none
  if (chosen) {
    const here = list => list.filter(s => dayOf(s) === chosen), open = here(view === 'own' ? upcoming() : slots), lost = here(taken())
    // Touch times to book them, and to see when the last one came. What is gone only tells when it came and went,
    // and does so right away on a day with nothing else.
    picks = view === 'own' ? [] : picks.filter(s => open.includes(s))
    if (view === 'own') opened = open.includes(opened) ? opened : undefined
    else if (!lost.concat(picks).includes(opened)) opened = picks.at(-1) || (open.length ? undefined : lost[0])
    const row = (s,type,text) => '<li class="'+type+'"><button data-time="'+s+'" aria-label="'+timeOf(s)+' '+text+'">'+timeOf(s)+'</button></li>'
    const p = opened && periodOf(opened), order = view === 'own' && opened && (d.config.orders || []).find(o => o.slots.includes(opened))
    const fresh = put('#day','<h2>'+long(chosen)+'</h2><ul>'+open.map(s => view === 'own' ? row(s,'own','geboekt') : fits(s) ? row(s,'fit','past bij u') : row(s,'other','past niet')).join('')
      +lost.map(s => row(s,'gone','al weg')).join('')+'</ul>'
      +'<div class="foot"><div id="story"></div><div id="order"></div></div>')
    for (const b of card.querySelectorAll('[data-time]')) b.setAttribute('aria-pressed',picks.includes(b.dataset.time) || b.dataset.time === opened)
    tell('#order',view === 'own' ? '<a class="add" href="agenda/'+chosen+'.ics" title="'+adding(open.length)+'" aria-label="'+adding(open.length)+'"></a>'
      : d.booking && picks.length ? '<button class="book" data-book="'+picks.join(' ')+'">'+(picks.length > 1 ? 'Boek deze '+picks.length : 'Boek afspraak')+'</button>' : '',fresh)
    // Of a booking: when it became available, and when it was booked.
    const known = [p && !p.cut && 'Beschikbaar '+brief(p.first),order && 'Geboekt '+brief(order.at)].filter(Boolean)
    // One short line: since when, or from when until when. After more than a day the dates are enough; the log has the hours.
    const date = t => brief(t).slice(0,-6)
    tell('#story',view === 'own' ? known.length ? '<button class="story" data-log="'+opened+'" title="Tonen in het logboek">'+known.join('<br>')+'</button>' : ''
      : !p ? '' : '<button class="story'+(p.gone ? ' lost' : '')+'" data-log="'+opened+'" title="Tonen in het logboek">'
      +(!p.gone ? p.cut ? 'Al langer' : 'Sinds <b>'+brief(p.first)+'</b>'
        : p.cut ? 'Tot <b>'+brief(p.gone)+'</b>'
        : '<b>'+(p.gone-p.first < 86400 ? brief(p.first)+'–'+hour(p.gone) : date(p.first)+' – '+date(p.gone))+'</b>')+'</button>',fresh)
  } else put('#day',jump || none)
  // The card grows or shrinks to what is in it now.
  moving?.cancel()
  const after = card.offsetHeight
  point()
  if (before && after && before !== after) moving = move(card,{height:[before+'px',after+'px'],minHeight:['0px','0px']})
}
// Only this part fades, the times above it stay as they are.
function tell(root, html, fresh) {
  const box = $(root)
  if (!fresh && drawn[root] === html) return
  drawn[root] = html
  for (const old of box.children) {
    old.classList.add('out')
    move(old,{opacity:[1,0]},{duration:220,fill:'forwards'}).onfinish = () => old.remove()
  }
  box.insertAdjacentHTML('beforeend',html)
  const line = box.querySelector(':scope>:not(.out)')
  if (line && !fresh) move(line,{opacity:[0,1]},{duration:480,delay:120,fill:'backwards'})
}
// The arrow of the card points at the chosen day: up on a phone, to its row on a wide screen.
function point() {
  const card = $('#day'), board = $('.board').getBoundingClientRect(), cell = $('#calendar [aria-pressed=true]')
  if (chosen) card.style.setProperty('--day',weekday(chosen))
  const spot = cell?.getBoundingClientRect(), middle = spot ? spot.top+spot.height/2-board.top : board.height/2
  const y = Math.max(0,Math.min(board.height-card.offsetHeight,middle-card.offsetHeight/2))
  card.style.setProperty('--y',y+'px')
  card.style.setProperty('--point',middle-y+'px')
}

// Keep the same day when it has both kinds, else go to the first one in this month.
function show(next, day=chosen) {
  view = next
  const days = shown().map(dayOf)
  chosen = days.concat(taken().map(dayOf)).includes(day) ? day : days.find(x => x.startsWith(month)) || days[0]
  month = (chosen || month).slice(0,7)
  render()
}

// The shop of this phone; a computer has none.
const shop = /iPhone|iPad/.test(navigator.userAgent) ? 'https://apps.apple.com/app/id1625396347' : /Android/.test(navigator.userAgent) && 'https://play.google.com/store/apps/details?id=io.heckel.ntfy'
const MAIL = {password:'Gmail aanvaardt het app-wachtwoord niet.',address:'Gmail aanvaardt het e-mailadres niet.',connection:'De laatste mail kon niet vertrekken.'}
const ready = () => !!d.mail.sender && !!d.config.mail?.to
// Where the mails go, and once from which Gmail address they leave.
function letters() {
  const error = d.mail.result?.error, other = !d.mail.sender || resend || error === 'password'
  return '<form id="letters"><label>Stuur de mails naar<input name="to" type="email" required maxlength="120" autocomplete="email" value="'+esc(d.config.mail?.to || '')+'"></label>'
    +(other ? '<p>De mails vertrekken vanuit een Gmail-adres. Maak daar één keer een <a href="https://myaccount.google.com/apppasswords" target="_blank" rel="noopener noreferrer">app-wachtwoord</a> voor, met als naam DIV. Google vraagt daarvoor tweestapsverificatie.</p>'
      +'<label>Gmail-adres<input name="user" type="email" required maxlength="120" autocomplete="off" value="'+esc(d.mail.sender || '')+'"></label>'
      +'<label>App-wachtwoord, 16 letters<input name="password" type="password" required autocomplete="off"></label>' : '')
    +(error ? '<p role="alert">'+esc(MAIL[error] || error)+'</p>' : '')
    +'<button>Bewaar en stuur een proefmail</button></form>'+(other ? '' : '<button class="quiet" data-sender>Andere afzender</button> ')
}
async function saveMail(form) {
  const {to,user,password} = Object.fromEntries(new FormData(form)), before = d.mail.result?.at
  if (password !== undefined && !/^[a-z]{16}$/i.test(password.replace(/\s/g,''))) return toast('Een app-wachtwoord van Google telt 16 letters.',true)
  let kept
  change(() => ({action:'mail',on:true,trial:true,to:to.trim(),...password === undefined ? {} : {user:user.trim(),password}}),'We sturen een proefmail…',() => { kept = true; resend = false })
  await queue
  for (let i = 0; kept && i < 12 && d.mail.result?.at === before; i++) {
    await new Promise(done => setTimeout(done,2500))
    await load()
  }
  if (!kept || d.mail.result?.at === before) return
  const error = d.mail.result.error
  toast(error ? MAIL[error] || error : 'De proefmail is vertrokken',!!error)
}
document.onsubmit = e => {
  if (e.target.id !== 'letters') return
  e.preventDefault()
  saveMail(e.target)
}
function renderSwitches() {
  const a = d.config.alerts || {}
  $('#alerts').setAttribute('aria-checked',!!a.on)
  $('#auto').setAttribute('aria-checked',!!d.config.auto)
  $('#mail').setAttribute('aria-checked',!!d.config.mail?.on)
  const text = {
    alerts:a.on && '<ol><li>Zet de gratis app '+(shop ? '<a href="'+shop+'" target="_blank" rel="noopener noreferrer">ntfy</a>' : '<strong>ntfy</strong>')+' op uw telefoon en sta meldingen toe.</li>'
      +'<li>Kopieer uw geheime naam.<div class="secret"><code>'+esc(a.topic)+'</code><button data-copy="'+esc(a.topic)+'">Kopieer</button></div></li>'
      +'<li>Tik in ntfy op <strong>+</strong>, plak de naam en tik op <strong>Subscribe</strong>. Laat “Use another server” uit.</li>'
      +'<li>Kom terug en test het.</li></ol><button data-trial>Stuur een proefbericht</button> ',
    mail:letters(),
    auto:d.config.auto && '<p>Automatisch boeken werkt nog niet. '+(!d.form ? 'Zodra er iets beschikbaar is, bewaren we één keer de boekingspagina van DIV. Er wordt niets verstuurd.' : d.form.captcha ? 'DIV controleert of een mens het formulier invult.' : 'De boekingspagina van DIV is al bewaard.')+'</p>',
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
  const steps = d.limits.looks, looks = d.config.looks
  $('#looks').textContent = looks
  $('[data-looks="-1"]').disabled = looks <= steps[0]
  $('[data-looks="1"]').disabled = looks >= steps.at(-1)
  put('#look',lookButton())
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
  const m = Math.round(d.median || 0)
  $('#gone').textContent = !d.closed ? '—' : m < 60 ? 'minder dan 1 uur' : (m/60).toLocaleString('nl-BE',{maximumFractionDigits:1})+' uur'
}

// What happened, the newest first: what came, what was gone again, and how often was looked in between.
function renderLog() {
  const log = new Map(), at = t => log.get(t) || log.set(t,{at:t,came:[],left:[]}).get(t)
  for (const [t,ok] of d.checks) at(t).failed = !ok
  for (const p of d.periods) {
    if (!p.cut) at(p.first).came.push(p)
    if (p.gone && !isBooked(p.slot)) at(p.gone).left.push(p)
  }
  for (const o of d.config.orders || []) at(o.at).booked = o.slots.map(slot => ({slot}))
  const found = hit && periodOf(hit), same = p => !!hit && p.slot.slice(0,16) === hit.slice(0,16), rows = []
  for (const e of [...log.values()].sort((a,b) => b.at-a.at)) {
    const add = (kind,more) => rows.push({at:e.at,day:dateOf(e.at),kind,...more})
    if (e.left.length) add('gone',{list:e.left,hit:!!found && found.gone === e.at})
    if (e.booked) add('own',{list:e.booked,hit:e.booked.some(same)})
    if (e.came.length) add(e.came.some(p => p.fit) ? 'fit' : 'other',{list:e.came,hit:found?.first === e.at})
    if (e.left.length || e.booked || e.came.length) continue
    // Looks without news become one line.
    const kind = e.failed ? 'failed' : 'seen', last = rows.at(-1)
    if (last?.kind === kind && last.day === dateOf(e.at)) last.n++
    else add(kind,{n:1})
  }
  // The times have the colour of their blocks in the calendar, in the order of the days.
  const times = r => {
    const days = {}
    for (const p of [...r.list].sort((a,b) => a.slot < b.slot ? -1 : 1)) (days[dayOf(p.slot)] ||= []).push(p)
    return Object.entries(days).map(([day,list]) => {
      const some = list.length > 8 && !list.some(same) ? list.slice(0,7) : list
      return '<span class="when">'+words(day,{weekday:'short',day:'numeric',month:'short',year:year(day)}).replaceAll('.','')+some.map(p => '<i class="'+(['gone','own'].includes(r.kind) ? r.kind : p.fit ? 'fit' : 'other')+(r.hit && same(p) ? ' hit' : '')+'">'+timeOf(p.slot)+'</i>').join('')+(some.length < list.length ? ' +'+(list.length-some.length) : '')+'</span>'
    }).join('')
  }
  const text = r => r.kind === 'seen' ? '<b>'+(r.n > 1 ? r.n+' keer gekeken' : 'Gekeken')+'</b>'
    : r.kind === 'failed' ? '<b>Kijken lukte niet</b>'+(r.n > 1 ? '<span>'+r.n+' keer</span>' : '')
    : '<b>'+({gone:'Al weg',own:'Geboekt'}[r.kind] || 'Beschikbaar')+'</b>'+times(r)
  // A few days are enough, unless one asks for more or looks for something older.
  const some = whole || rows.findLastIndex(r => r.hit) >= 12 ? rows : rows.slice(0,12)
  let day, html = ''
  for (const r of some) {
    if (r.day !== day) html += '<li class="day">'+(r.day === today() ? 'vandaag' : long(r.day))+'</li>'
    day = r.day
    html += '<li class="'+r.kind+(r.hit ? ' hit' : '')+'"><time>'+hour(r.at)+'</time><div>'+text(r)+'</div></li>'
  }
  if (some.length < rows.length) html += '<li class="rest"><button class="quiet" data-whole>Toon alles</button></li>'
  put('#log',html || '<li class="rest">Nog niets gebeurd.</li>')
}
// Show in the log when a time came and when it was gone again.
function toLog(slot) {
  hit = slot
  renderLog()
  $('#logbook').focus({preventScroll:true})
  const rows = $$('#log li.hit').map(e => e.getBoundingClientRect())
  if (!rows.length) return $('#logbook').scrollIntoView()
  const top = rows[0].top, bottom = rows.at(-1).bottom
  // Both in the middle of the screen, or else the last one at the top.
  scrollTo({top:scrollY+(bottom-top < innerHeight*.8 ? (top+bottom-innerHeight)/2 : top-90)})
}

// Every look with its steps, for whoever looks after the app.
function renderRecords() {
  const more = r => [esc(r.status),r.seconds === undefined ? '' : r.seconds+' s',r.full ? 'volboekt' : r.observed && r.observed.length+' beschikbaar',r.matches?.length && r.matches.length+' past'].filter(Boolean).join(', ')
  put('#records',(d.runs.map(r => '<li><b>'+moment(r.at)+'</b> '+more(r)+(r.trace?.length ? '<small>'+r.trace.map(esc).join('<br>')+'</small>' : '')+'</li>').join('') || '<li>Nog geen controles.</li>')
    +(d.form ? '<li>Formulier van DIV: '+d.form.fields.map(f => esc(f.label || f.type)+(f.required ? ' (verplicht)' : '')).join(', ')+'</li>' : ''))
}

// Behind the grey words at the very bottom.
function renderOptions() {
  const on = !!d.config.every, topic = esc(d.config.alerts?.topic)
  $('#every').setAttribute('aria-checked',on)
  put('#follow',on ? '<p>Volg deze naam in de app ntfy:</p><div class="secret"><code>'+topic+'</code><button data-copy="'+topic+'">Kopieer</button></div>' : '')
  put('#passwords',d.passwords.map(n => '<li><span>'+esc(n)+'</span><button class="quiet" data-forget="'+esc(n)+'">Verwijder</button></li>').join(''))
}
$('#extra').onsubmit = e => {
  e.preventDefault()
  const form = e.target, name = form.elements.name.value.trim(), password = form.elements.password.value
  if (!name) return
  if (d.passwords.includes(name)) return toast('Die naam bestaat al.',true)
  change(() => ({action:'password',name,password}),'Wachtwoord toegevoegd')
  form.reset()
}

document.onclick = async e => {
  if (e.target.closest('.say-seen')) {
    e.preventDefault()
    return toChecks()
  }
  // "Al weg" in the legend shows the first day with such a time.
  if (d && gone().length && e.target.closest('.legend .gone')) return show('free',dayOf(gone()[0]))
  // A computer only downloads the file; a phone opens its calendar by itself.
  const add = e.target.closest('.add')
  if (add) {
    localStorage.setItem(add.id === 'book' ? 'div-hint-boek' : 'div-hint','gezien')
    document.body.classList.remove('hint')
    if (add.id !== 'book' && matchMedia('(hover:hover)').matches) toast('Open het bestand om dit in uw agenda te zetten')
  }
  const b = e.target.closest('button')
  if (!b || !d && b.id !== 'logout') return
  const x = b.dataset, a = d?.config.alerts || {}
  if (b.id === 'logout') {
    await fetch('logout',{method:'POST',headers:{'Content-Type':'application/json','X-DIV':'1'},body:'{}'})
    return location.reload()
  }
  if (x.month) { month = x.month; chosen = shown().map(dayOf).find(day => day.startsWith(month)); render() }
  if (x.first !== undefined) { chosen = first(); month = chosen.slice(0,7); render() }
  if (b.id === 'view') {
    // A name selects its own side; the switch itself changes sides.
    const next = e.target.dataset.view || (view === 'own' ? 'free' : 'own')
    if (next !== view) show(next)
  }
  // A faded day belongs to the other side, so the switch moves along.
  // With nothing open, the same day again closes it.
  if (x.day) b.matches('.dim') ? show(view === 'own' ? 'free' : 'own',x.day) : show(view,x.day === chosen && !first() ? null : x.day)
  if (x.look !== undefined) ask()
  if (x.book) book(x.book.split(' '))
  if (x.time) {
    if (!free().includes(x.time)) opened = opened === x.time ? undefined : x.time
    else {
      const on = !picks.includes(x.time)
      picks = [...d.booking ? picks.filter(s => s !== x.time) : [],...on ? [x.time] : []]
      opened = picks.at(-1)
    }
    renderDay(free())
  }
  if (x.log) toLog(x.log)
  if (x.whole !== undefined) { whole = true; renderLog() }
  if (b.id === 'alerts') { help = a.on ? '' : 'alerts'; change(c => ({action:'alerts',on:!c.alerts?.on})) }
  if (b.id === 'mail') {
    const on = !!d.config.mail?.on
    help = on || help === 'mail' ? '' : 'mail'
    resend = false
    if (ready()) change(c => ({action:'mail',on:!on}))
    else renderSwitches()
  }
  if (x.sender !== undefined) { resend = true; renderSwitches() }
  if (b.id === 'auto') { help = d.config.auto ? '' : 'auto'; change(c => ({action:'auto',on:!c.auto})) }
  if (b.id === 'dev') {
    const box = $('#options'), open = box.hidden
    box.hidden = !open
    b.setAttribute('aria-expanded',open)
    if (open) {
      move(box,{height:['0px',box.offsetHeight+'px'],opacity:[0,1]},{duration:300})
      box.scrollIntoView({block:'nearest'})
    }
  }
  if (b.id === 'every') change(c => ({action:'every',on:!c.every}),d.config.every ? 'Opgeslagen' : 'Er komt nu een proefbericht')
  if (x.forget) change(() => ({action:'password',name:x.forget}),'Wachtwoord verwijderd')
  if (x.copy) navigator.clipboard.writeText(x.copy).then(() => toast('Gekopieerd'),() => toast('Houd uw vinger op de naam om ze te kopiëren.',true))
  if (x.trial !== undefined) change(() => ({action:'alerts',on:true,trial:true}),'Het proefbericht komt eraan')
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
  if (x.looks) settings(c => { const steps = d.limits.looks; return {looks:steps[Math.min(steps.length-1,Math.max(0,steps.indexOf(c.looks)+ +x.looks))]} })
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
addEventListener('resize',() => { if (d) point() })
setInterval(() => { if (d) renderChecks() },20000)
setInterval(() => { if (!document.hidden) queue = queue.then(load) },60000)
load()
