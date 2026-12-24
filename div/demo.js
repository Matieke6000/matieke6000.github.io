// Stand-in for the server, so the real dashboard can be tried on a static page.
// The times are invented. Changes stay in this browser; nothing is sent or booked.
(() => {
const KEY = 'div-demo', FULL = 'div-demo-vol', ZONE = 'Europe/Brussels', HOUR = 3600, HOURS = 72
const AGENDA = 'https://agenda.appoint.be/e/aHN0UVJrME14VXRZZjhHUXhFQzBIUWEvRkQyNEtvQ0dxbEgzdW84TkNqK2RtdmhXa2tPd0g4bTZIcWlvUDR6VzRIdHg2anZiY1JBK2xaRTNVZTlGY2tWWWZUZWtiR0RY'
const START = {days:[1,4], reserve:[], start:'14:00', end:'16:00', preferred:['15:00','15:10'], daily:2, weekly:4, confirmed:{}}
const LIMITS = {daily:2, weekly:14}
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
// The invented free times are in the week of this Monday, some booked ones three weeks earlier.
function monday(now=Date.now()/1000) {
  const day = plus(local(now).slice(0,10),52)
  return plus(day,(8-weekday(day))%7)
}
const settings = () => JSON.parse(localStorage.getItem(KEY)) || {...START, bookings:[plus(monday(),-21)+'T15:00',plus(monday(),-21)+'T15:10',plus(monday(),3)+'T15:30']}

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

// Three days of invented hourly checks, counted back from now.
function checks(now, booked=false) {
  const last = Math.floor((now-1020)/HOUR)*HOUR+1020
  const first = monday(now)
  const dates = [0,1,2,3,4,5,6].map(n => plus(first,n))
  // weekday in that week, time, hours ago it appeared, hours ago it was gone
  const plan = [
    [0,'14:30',29,-1],[0,'15:00',29,-1],[0,'15:10',26,-1],[0,'16:20',29,-1],[0,'15:30',51,47],[0,'14:50',33,31],
    [2,'11:00',20,-1],[2,'11:10',20,-1],[2,'11:20',20,12],[2,'13:40',55,54],
    [3,'09:30',44,41],[3,'14:40',9,-1],[3,'15:00',9,-1],[3,'15:10',7,-1],[3,'15:20',7,3]]
  const rows = []
  for (let ago=HOURS-1; ago>=0; ago--) {
    const row = {at:last-ago*HOUR, status:'ok', seconds:+(3.4+ago%7/5).toFixed(2), trace:['0.6s document HTTP 200']}
    rows.push(row)
    if (ago === 38) { row.status = 'agenda TimeoutError'; row.seconds = 41.2; continue }
    const observed = plan.filter(p => p[2] >= ago && p[3] < ago && !(booked && ago < 3)).map(p => slot(dates[p[0]],p[1])).sort()
    row.trace.push('2.6s klik Ga naar de eerst mogelijke afspraak', observed.length ? '3.4s '+observed.length+' vrij' : '3.4s melding: volledig volboekt')
    Object.assign(row, {observed, coverage:observed.length ? dates : [], full:!observed.length, matches:select(observed,START,row.at), revision:0})
  }
  return rows
}
// The same bookkeeping as history.summary().
function summary(rows) {
  const active = {}, previous = {}, periods = []
  let booked = null
  for (const row of rows) {
    if (!row.observed) continue
    for (const s of Object.keys(active))
      if ((row.full || row.coverage.includes(s.slice(0,10))) && !row.observed.includes(s) && row.at < Date.parse(s)/1000) { active[s].gone = row.at; delete active[s] }
    for (const s of row.observed) {
      if (!active[s]) periods.push(active[s] = {slot:s, before:Math.max(previous[s.slice(0,10)] || 0, booked || 0) || null, first:row.at, cut:false, lead:Math.round((Date.parse(s)/1000-row.at)/8640)/10, gone:null})
      active[s].last = row.at
    }
    for (const day of row.coverage) previous[day] = row.at
    if (row.full) booked = row.at
  }
  const spans = periods.filter(p => p.gone).map(p => (p.last-p.first)/60).sort((a,b) => a-b), n = spans.length
  return {count:rows.length, since:rows[0].at, runs:rows.slice(-100).reverse(), periods:periods.reverse(),
    median:n ? (spans[Math.floor((n-1)/2)]+spans[Math.floor(n/2)])/2 : null, closed:n, censored:Object.keys(active).length}
}
function info(now=Date.now()/1000) {
  const rows = checks(now, !!localStorage.getItem(FULL)), last = rows.at(-1), config = settings()
  return {state:{...last, checked:last.at, success:last.at}, config, form:null, url:AGENDA, choices:select(last.observed,config,now), due:last.at+HOUR, limits:LIMITS, ...summary(rows)}
}

function valid(c) {
  const clock = /^([01]\d|2[0-3]):[0-5]\d$/, days = [...c.days,...c.reserve], [a,b] = c.preferred, whole = (n,max) => Number.isInteger(n) && n >= 1 && n <= max
  return c.days.length && new Set(days).size === days.length && [c.start,c.end,a,b].every(t => clock.test(t))
    && c.start <= a && a < b && b <= c.end && minutes(b)-minutes(a) === 10 && whole(c.daily,LIMITS.daily) && whole(c.weekly,LIMITS.weekly)
}
function save(data) {
  const c = settings(), booked = new Set(c.bookings || [])
  if (data.revision !== (c.revision || 0)) return 409
  if (data.action === 'settings') {
    for (const k of ['days','reserve','preferred','daily','weekly','start','end']) c[k] = data[k]
    if (!valid(c)) return 400
  } else if (data.action === 'add' || data.action === 'remove') {
    const hour = +data.slot.slice(11,13)
    if (!/^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(data.slot) || data.slot < '2000' || hour < 6 || hour > 22) return 400
    booked[data.action === 'add' ? 'add' : 'delete'](data.slot)
    c.bookings = [...booked].sort()
  } else if (data.action === 'alerts') c.alerts = {on:data.on, topic:'jouw-naam-komt-hier'}
  else if (data.action === 'auto') c.auto = data.on
  else return 400
  c.revision = data.revision+1
  localStorage.setItem(KEY, JSON.stringify(c))
  return 200
}
// The same file as dashboard.calendar().
function calendar(items) {
  const stamp = new Date().toISOString().replace(/[-:]|\.\d+/g,'')
  return ['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//DIV Monitor//NL','CALSCALE:GREGORIAN',
    'BEGIN:VTIMEZONE','TZID:Europe/Brussels','BEGIN:DAYLIGHT','DTSTART:19960331T020000',
    'TZOFFSETFROM:+0100','TZOFFSETTO:+0200','RRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=-1SU',
    'END:DAYLIGHT','BEGIN:STANDARD','DTSTART:19961027T030000','TZOFFSETFROM:+0200',
    'TZOFFSETTO:+0100','RRULE:FREQ=YEARLY;BYMONTH=10;BYDAY=-1SU','END:STANDARD','END:VTIMEZONE',
    ...items.flatMap(s => { const at = s.replace(/[-:]/g,''); return ['BEGIN:VEVENT','UID:'+at+'@div-alken.local','DTSTAMP:'+stamp,
      'DTSTART;TZID=Europe/Brussels:'+at+'00','DURATION:PT10M','SUMMARY:DIV Alken - Invoer inschrijving','CLASS:PRIVATE','END:VEVENT'] }),
    'END:VCALENDAR',''].join('\r\n')
}

window.fetch = async (url, options={}) => {
  const answer = (body, status=200) => new Response(JSON.stringify(body), {status, headers:{'Content-Type':'application/json'}})
  if (url === 'logout') { for (const k of [KEY,FULL]) localStorage.removeItem(k); return answer({}) }
  if (options.method !== 'POST') return answer(info())
  const status = save(JSON.parse(options.body))
  return answer({}, status)
}
// Show both faces of the calendar: with free times and fully booked.
const face = document.querySelector('#face'), full = !!localStorage.getItem(FULL)
face.textContent = full ? 'Toon vrije tijden' : 'Toon volboekt'
face.onclick = () => { localStorage.setItem(FULL, full ? '' : '1'); location.reload() }
document.addEventListener('click', e => {
  const link = e.target.closest('a[href^="calendar.ics"]')
  if (!link) return
  e.preventDefault()
  const one = new URL(link.href).searchParams.get('slot')
  const file = document.createElement('a')
  file.href = URL.createObjectURL(new Blob([calendar((settings().bookings || []).filter(s => !one || s === one))], {type:'text/calendar'}))
  file.download = 'div-alken-demo.ics'
  file.click()
})
window.demo = {select, summary, checks, info, valid}
})()
