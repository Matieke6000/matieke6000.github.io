// Stand-in for the server, so the real dashboard can be tried on a static page.
// The times are invented. Changes stay in this browser and nothing is booked.
// Only the messages to test with are real: they go to ntfy when one asks for them, under a name made up for this browser.
(() => {
const KEY = 'div-demo-3', ZONE = 'Europe/Brussels', HOUR = 3600, HOURS = 480
const AGENDA = 'https://agenda.appoint.be/e/aHN0UVJrME14VXRZZjhHUXhFQzBIUWEvRkQyNEtvQ0dxbEgzdW84TkNqK2RtdmhXa2tPd0g4bTZIcWlvUDR6VzRIdHg2anZiY1JBK2xaRTNVZTlGY2tWWWZUZWtiR0RY'
const START = {days:[1,4], reserve:[], start:'14:00', end:'16:00', preferred:['15:00','15:10'], daily:2, weekly:4, looks:24, confirmed:{}}
const LIMITS = {daily:2, weekly:14, looks:[1,2,3,4,6,8,12,24]}
const pad = n => String(n).padStart(2,'0')
const local = s => new Intl.DateTimeFormat('sv-SE',{timeZone:ZONE,dateStyle:'short',timeStyle:'short'}).format(s*1000).replace(' ','T')
const minutes = t => +t.slice(0,2)*60 + +t.slice(3,5)
const weekday = day => new Date(day+'T12:00Z').getUTCDay() || 7
const plus = (day,n) => new Date(Date.parse(day+'T12:00Z')+n*864e5).toISOString().slice(0,10)

// '2027-02-15', '15:00' -> '2027-02-15T15:00+01:00'
function slot(day, time) {
  const utc = Date.parse(day+'T'+time+'Z')/1000
  for (const h of [1,2]) if (local(utc-h*HOUR) === day+'T'+time) return day+'T'+time+'+0'+h+':00'
}
function week(day) {
  const thursday = plus(day, 4-weekday(day))
  return thursday.slice(0,4)+'-'+Math.floor((Date.parse(thursday)-Date.parse(thursday.slice(0,4)+'-01-01'))/6048e5)
}
// The invented free times are in the week of this Monday, the booked ones in the week before and on the Thursday, which then has all three kinds.
function monday(now=Date.now()/1000) {
  const day = plus(local(now).slice(0,10),52)
  return plus(day,(8-weekday(day))%7)
}
// Shows how the page looks when DIV has nothing left.
const full = ['?onbeschikbaar','?volboekt'].includes(location.search)
// build.sh makes the calendar files for these days.
const booked = now => [plus(monday(now),-7)+'T15:00',plus(monday(now),-7)+'T15:10',plus(monday(now),3)+'T15:30']
// What one books here is forgotten when the page is loaded again, so it can be tried again.
const mine = [], passwords = [], letters = {sender:null, result:null}
let letter
const made = now => Date.parse(slot(plus(local(now).slice(0,10),-6),'14:20'))/1000
const settings = () => {
  const orders = [{at:made(Date.now()/1000), slots:booked()}, ...mine]
  return {...START, ...JSON.parse(localStorage.getItem(KEY)), bookings:orders.flatMap(o => o.slots).sort(), orders, mail:letter}
}

// The same choice as preferences.select() and ranked().
function ranked(group, room, wanted) {
  const left = [...group].sort((a,b) => a-b), out = []
  while (room >= 2 && left.length >= 2) {
    let best
    for (let i=0; i<left.length; i++) for (let j=i+1; j<left.length; j++) {
      const a = left[i], b = left[j]
      const score = [b-a === 10 ? 0 : 1, Math.abs(a-wanted[0])+Math.abs(b-wanted[1]), a]
      const k = best ? score.findIndex((x,n) => x !== best.score[n]) : 0
      if (!best || k >= 0 && score[k] < best.score[k]) best = {score, pair:[a,b]}
    }
    for (const m of best.pair) { left.splice(left.indexOf(m),1); out.push(m) }
    room -= 2
  }
  if (room && left.length) {
    const far = m => Math.min(...wanted.map(x => Math.abs(m-x)))
    out.push(left.reduce((a,b) => far(b) < far(a) ? b : a))
  }
  return out
}
function select(slots, c, now) {
  const booked = c.bookings || [], confirmed = {...c.confirmed}, used = {}, groups = {}, chosen = []
  for (const s of booked) confirmed[s.slice(0,10)] = (confirmed[s.slice(0,10)] || 0)+1
  for (const [day,n] of Object.entries(confirmed)) used[week(day)] = (used[week(day)] || 0)+n
  const days = [...c.days, ...c.reserve]
  for (const s of slots) {
    const day = s.slice(0,10), time = s.slice(11,16)
    if (booked.includes(s.slice(0,16)) || Date.parse(s)/1000 <= now || !days.includes(weekday(day)) || time < c.start || time > c.end) continue
    ;(groups[day] ||= new Set()).add(minutes(time))
  }
  const monday = day => plus(day, 1-weekday(day))
  const order = Object.keys(groups).sort((a,b) => monday(a) < monday(b) ? -1 : monday(a) > monday(b) ? 1 : days.indexOf(weekday(a))-days.indexOf(weekday(b)))
  for (const day of order) {
    const room = Math.min(c.daily-(confirmed[day] || 0), c.weekly-(used[week(day)] || 0))
    if (room <= 0) continue
    for (const m of ranked(groups[day], room, c.preferred.map(minutes))) {
      chosen.push(slot(day, pad(Math.floor(m/60))+':'+pad(m%60)))
      used[week(day)] = (used[week(day)] || 0)+1
    }
  }
  return chosen
}

// Twenty days of invented hourly checks, counted back from now.
function checks(now, empty=false) {
  const last = Math.floor((now-1020)/HOUR)*HOUR+1020
  const first = monday(now)
  const dates = [...Array(14)].map((_,n) => plus(first,n))
  // weekday in that week, time, hours ago it appeared, hours ago it was gone
  const plan = [
    [0,'14:30',29,-1],[0,'15:00',29,-1],[0,'15:10',26,-1],[0,'16:20',29,-1],[0,'15:30',51,47],[0,'14:50',33,31],
    [2,'11:00',20,-1],[2,'11:10',20,-1],[2,'11:20',20,12],[2,'13:40',55,54],
    [3,'09:30',44,41],[3,'14:40',9,-1],[3,'15:00',9,-1],[3,'15:10',7,-1],[3,'15:20',7,3],
    [7,'15:00',30,26],[7,'15:10',30,25]]
  // With nothing left it all went a while ago.
  const shift = empty ? 136 : 0, rows = []
  // The first bookings were there for a few hours before they were booked.
  const early = booked(now).map(s => slot(s.slice(0,10),s.slice(11))), days = [...Array(7)].map((_,n) => plus(first,n-7)).concat(dates)
  for (let ago=HOURS-1; ago>=0; ago--) {
    const row = {at:last-ago*HOUR, status:'ok', seconds:+(3.4+ago%7/5).toFixed(2), trace:['0.6s document HTTP 200']}
    rows.push(row)
    if ([38,121,122,123,260].includes(ago)) { row.status = 'agenda TimeoutError'; row.seconds = 41.2; continue }
    const observed = plan.filter(p => p[2]+shift >= ago && p[3]+shift < ago).map(p => slot(dates[p[0]],p[1])).concat(row.at > made(now)-3*HOUR && row.at <= made(now) ? early : []).sort()
    row.trace.push('2.6s klik Ga naar de eerst mogelijke afspraak', observed.length ? '3.4s '+observed.length+' vrij' : '3.4s melding: volledig volboekt')
    Object.assign(row, {observed, coverage:observed.length ? days : [], full:!observed.length, matches:select(observed,START,row.at), revision:0})
  }
  return rows
}
// The same bookkeeping as history.summary().
function summary(rows, since=0) {
  const active = {}, previous = {}, periods = [], days = {}
  let booked = null
  for (const row of rows) {
    if (!row.observed) continue
    const date = local(row.at).slice(0,10)
    if (row.at > since) days[date] = (days[date] || 0)+1
    for (const s of Object.keys(active))
      if ((row.full || row.coverage.includes(s.slice(0,10))) && !row.observed.includes(s) && row.at < Date.parse(s)/1000) { active[s].gone = row.at; delete active[s] }
    for (const s of row.observed) {
      if (!active[s]) periods.push(active[s] = {slot:s, before:Math.max(previous[s.slice(0,10)] || 0, booked || 0) || null, first:row.at, cut:false, lead:Math.round((Date.parse(s)/1000-row.at)/8640)/10, gone:null, fit:false})
      active[s].last = row.at
      active[s].fit ||= row.matches.includes(s)
    }
    for (const day of row.coverage) previous[day] = row.at
    if (row.full) booked = row.at
  }
  const spans = periods.filter(p => p.gone).map(p => (p.last-p.first)/60).sort((a,b) => a-b), n = spans.length
  return {count:rows.length, since:rows[0].at, runs:rows.slice(-100).reverse(), checks:rows.slice(-500).map(r => [r.at,+(r.status === 'ok')]), days, periods:periods.reverse(),
    median:n ? (spans[Math.floor((n-1)/2)]+spans[Math.floor(n/2)])/2 : null, closed:n, censored:Object.keys(active).length}
}
// A look on request takes a moment, and is possible once an hour.
let asked = 0
const WAIT = 3
function info(now=Date.now()/1000) {
  const rows = checks(now, full).filter(r => r.at <= asked || r.at > asked+1800), config = settings()
  if (asked && now >= asked+WAIT) rows.splice(rows.filter(r => r.at <= asked).length,0,{...rows.at(-1), at:Math.floor(asked)})
  const past = summary(rows,config.orders.at(-1).at)
  const last = rows.at(-1), look = now < asked+WAIT ? 'busy' : now < asked+HOUR ? 'wait' : 'ready'
  return {state:{...last, checked:last.at, success:last.at, asked}, look, config, form:null, url:AGENDA, choices:select(last.observed,config,now),
    due:Math.ceil((Math.max(now+1,last.at+24/config.looks*HOUR-1800)-1020)/HOUR)*HOUR+1020, booking:true, passwords, mail:letters, limits:LIMITS, ...past}
}

function valid(c) {
  const clock = /^([01]\d|2[0-3]):[0-5]\d$/, days = [...c.days,...c.reserve], [a,b] = c.preferred, whole = (n,max) => Number.isInteger(n) && n >= 1 && n <= max
  return c.days.length && new Set(days).size === days.length && [c.start,c.end,a,b].every(t => clock.test(t))
    && c.start <= a && a < b && b <= c.end && minutes(b)-minutes(a) === 10 && whole(c.daily,LIMITS.daily) && whole(c.weekly,LIMITS.weekly) && LIMITS.looks.includes(c.looks)
}
function save(data) {
  if (data.action === 'check') {
    if (info().look !== 'ready') return 409
    asked = Date.now()/1000
    return 200
  }
  const c = settings()
  if (data.action === 'book') {
    const open = info().state.observed
    if (!data.slots.length || !data.slots.every(s => open.includes(s) && !c.bookings.includes(s.slice(0,16)))) return 409
    mine.push({at:Math.floor(Date.now()/1000), slots:data.slots.map(s => s.slice(0,16))})
    return 200
  }
  if (data.action === 'password') {
    // Only the name, until the page is loaded again: a demo has nothing to protect.
    data.password ? passwords.push(data.name) : passwords.splice(passwords.indexOf(data.name),1)
    return 200
  }
  if (data.revision !== (c.revision || 0)) return 409
  if (data.action === 'settings') {
    for (const k of ['days','reserve','preferred','daily','weekly','looks','start','end']) c[k] = data[k]
    if (!valid(c)) return 400
  } else if (data.action === 'mail') {
    // A static page cannot mail, and keeps no address either.
    if (data.user) letters.sender = data.user
    if (data.trial) letters.result = {at:Date.now()/1000, error:'In de demo vertrekt er geen mail.'}
    c.mail = letter = {on:data.on, to:data.to || letter?.to}
    return 200
  } else if (['alerts','every'].includes(data.action)) {
    c.alerts = {on:!!c.alerts?.on, topic:/^div-demo-/.test(c.alerts?.topic) ? c.alerts.topic : 'div-demo-'+[...crypto.getRandomValues(new Uint8Array(6))].map(n => n.toString(16).padStart(2,'0')).join('')}
    if (data.action === 'every') c.every = data.on
    else c.alerts.on = data.on
  }
  else if (data.action === 'auto') c.auto = data.on
  else return 400
  c.revision = data.revision+1
  localStorage.setItem(KEY, JSON.stringify(c))
  return 200
}
const send = window.fetch
window.fetch = async (url, options={}) => {
  const answer = (body, status=200) => new Response(JSON.stringify(body), {status, headers:{'Content-Type':'application/json'}})
  if (options.method !== 'POST') return answer(info())
  const data = JSON.parse(options.body), status = save(data)
  // A message after every look, and one right away when that is switched on.
  const text = status !== 200 ? '' : data.trial && data.action === 'alerts' || data.action === 'every' && data.on ? 'de berichten werken.' : data.action === 'check' && settings().every ? 'net gekeken.' : ''
  if (text && !(await send('https://ntfy.sh/'+settings().alerts.topic,{method:'POST',body:'DIV Alken (demo): '+text})).ok) throw Error()
  return answer(status === 200 && options.body.includes('"book"') ? {note:'Geboekt (demo, niet echt)'} : {}, status)
}
// The same file as agenda.calendar(). The ready made files only know the first bookings.
function calendar(slots, stamp=Date.now()) {
  const utc = ms => new Date(ms).toISOString().replace(/[-:]|\.\d+/g,''), lines = ['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//DIV Monitor//NL','CALSCALE:GREGORIAN','METHOD:PUBLISH']
  for (const s of slots) {
    const start = Date.parse(slot(s.slice(0,10),s.slice(11)))
    lines.push('BEGIN:VEVENT','UID:'+s.replace(/[-:]/g,'')+'@div-alken.local','DTSTAMP:'+utc(stamp),'DTSTART:'+utc(start),'DTEND:'+utc(start+6e5),'SUMMARY:Afspraak DIV Alken',
      'LOCATION:DIV Alken\\, Kolmen 1214\\, 3570 Alken','CLASS:PRIVATE','END:VEVENT')
  }
  return [...lines,'END:VCALENDAR',''].join('\r\n')
}
addEventListener('click',e => {
  const link = e.target.closest?.('a.add'), [,later,day] = link?.href.match(/(vanaf-)?([\d-]+)\.ics$/) || []
  if (!day || !mine.length) return
  link.href = 'data:text/calendar;charset=utf-8,'+encodeURIComponent(calendar(settings().bookings.filter(s => later ? s.slice(0,10) >= day : s.startsWith(day))))
  if (matchMedia('(hover:hover)').matches) link.download = 'div-alken.ics'
},true)
// The hints come back on every visit, so they can be tried again.
for (const key of ['div-hint','div-hint-boek']) localStorage.removeItem(key)
window.demo = {booked, calendar, select, summary, checks, info, valid}
})()
