import { useEffect, useRef, useState } from 'react'
import { CHAPTERS, CHAPTER_BLURBS, CHAPTER_COLOURS, LESSONS, ON_DECKS, chapterOf, inChapter, lessonNo, todaysEars, EARS_NAMES, type Lesson } from '../game/lessons'
import { store, useSave, FREE_LESSONS_A_DAY, type Save } from '../game/store'
import { Days } from '../game/core'
import { Eyebrow, Icon, Key, Sheet, toast } from '../ui/bits'

/** The first lesson still to pass, from the chapter you started in. */
export function nextUp(s: Save): Lesson | null {
  return LESSONS.find(l => chapterOf(l.id) >= s.level && !s.passed.includes(l.id)) ?? LESSONS.find(l => !s.passed.includes(l.id)) ?? null
}
export function isOpen(s: Save, l: Lesson) {
  if (s.passed.includes(l.id) || chapterOf(l.id) < s.level) return true
  const n = nextUp(s)
  return !!n && n.id === l.id
}

export function Learn({ start, onResident, initial }: { start: (l: Lesson) => void; onResident: () => void; initial?: number }) {
  const s = useSave()
  const next = nextUp(s)
  const [sel, setSel] = useState<number | null>(initial ?? null)
  const [active, setActive] = useState<number>(chapterOf(initial ?? next?.id ?? 0))
  const [help, setHelp] = useState(false)
  const sections = useRef<(HTMLDivElement | null)[]>([])
  const curNode = useRef<HTMLDivElement | null>(null)
  const done = s.passed.filter(id => LESSONS.some(l => l.id === id)).length
  const left = store.lessonsLeft()
  const ears = todaysEars(s.skills)
  const earsDone = s.earsDay === Days.key()
  const weakest = ears.kind === 'faster' ? 0 : ears.kind === 'timing' ? 1 : 2
  const k = typeof window !== 'undefined' && window.innerWidth < 520 ? 0.55 : 1
  const swing = [0, 70, 110, 70, 0, -70, -110, -70].map(x => x * k)

  // the pinned header follows whichever chapter you've scrolled into
  useEffect(() => {
    const onScroll = () => {
      let c = 0
      sections.current.forEach((el, i) => { if (el && el.getBoundingClientRect().top <= 150) c = i })
      setActive(c)
    }
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])
  // open on the lesson you're up to
  useEffect(() => {
    const target = initial !== undefined ? document.getElementById('node-' + initial) : curNode.current
    target?.scrollIntoView({ block: 'center' })
  }, [initial])
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') setSel(null) }
    window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k)
  }, [])

  const ch = inChapter(active)
  const chPassed = ch.filter(l => s.passed.includes(l.id)).length

  return (
    <div className="fade-in" style={{ ['--glow' as any]: 'var(--vu)' }}>
      <div className="row" style={{ gap: 16, height: 44 }}>
        <h1 className="h1" style={{ fontSize: 34 }}>LEARN</h1>
        <div className="progress grow"><i style={{ width: `${(done / LESSONS.length) * 100}%` }} /></div>
        <div className="mono muted num">{done} OF {LESSONS.length}</div>
        <button onClick={() => setHelp(true)} aria-label="How lessons work" style={{ width: 38, height: 38, borderRadius: '50%', border: '1px solid var(--line)', fontWeight: 800 }}>?</button>
      </div>
      <div className="row small muted" style={{ marginBottom: 12, gap: 8, flexWrap: 'wrap' }}>
        <span className="chip" style={{ color: left ? 'var(--bone)' : 'var(--muted)' }}>{left} of {FREE_LESSONS_A_DAY} new lessons left today</span>
        <span>Replays and Today's ears don't count.</span>
      </div>

      <div className="row" style={{ gap: 32, alignItems: 'flex-start' }}>
        <div className="col grow" style={{ maxWidth: 560, gap: 0 }} onClick={e => { if (!(e.target as HTMLElement).closest('.node, .lesson-pop')) setSel(null) }}>
          <div className="chapter-sticky" style={{ ['--cc' as any]: CHAPTER_COLOURS[active] }}>
            <div className="mono" style={{ opacity: 0.75 }}>CHAPTER {active + 1} · {chPassed} OF {ch.length}{active < s.level && chPassed < ch.length ? ' · SKIPPED AHEAD' : ''}</div>
            <div style={{ fontSize: 22, fontWeight: 800, marginTop: 2 }}>{CHAPTERS[active]}</div>
          </div>
          {CHAPTERS.map((name, c) => (
            <div key={c} ref={el => { sections.current[c] = el }} style={{ paddingTop: c ? 8 : 18 }}>
              {c > 0 && <div className="chapter-divider"><span>{name}</span></div>}
              <div className="small muted" style={{ textAlign: 'center', margin: '2px 0 10px' }}>{CHAPTER_BLURBS[c]}</div>
              {inChapter(c).map((l, i) => {
                const st = s.passed.includes(l.id) ? 'done' : next?.id === l.id ? 'cur' : isOpen(s, l) ? 'open' : 'lock'
                const x = swing[i % swing.length]
                return (
                  <div key={l.id}>
                    <div id={'node-' + l.id} ref={st === 'cur' ? curNode : undefined} style={{ display: 'flex', justifyContent: 'center', margin: st === 'cur' ? '40px 0 14px' : '10px 0 14px', transform: `translateX(${x}px)`, position: 'relative' }}>
                      {st === 'cur' && sel !== l.id && <div className="start-flag">START</div>}
                      <button className={`node ${st}${sel === l.id ? ' sel' : ''}`} style={st === 'cur' ? { ['--cc' as any]: CHAPTER_COLOURS[c] } : undefined} onClick={() => setSel(sel === l.id ? null : l.id)} aria-expanded={sel === l.id} aria-label={`Lesson ${lessonNo(l)}: ${l.title}${st === 'lock' ? ', locked' : ''}`}>
                        {st === 'done' ? '✓' : st === 'lock' ? <svg width="18" height="20" viewBox="0 0 18 20"><rect x="2" y="8" width="14" height="11" rx="3" fill="currentColor" /><path d="M5 8V6a4 4 0 0 1 8 0v2" stroke="currentColor" strokeWidth="2.4" fill="none" /></svg> : l.drill ? '◉' : '▶'}
                      </button>
                    </div>
                    {sel === l.id && <LessonPop l={l} s={s} colour={CHAPTER_COLOURS[c]} arrowX={x} start={start} onResident={onResident} close={() => setSel(null)} />}
                  </div>
                )
              })}
            </div>
          ))}
          <div style={{ height: 120 }} />
        </div>
        <div className="desk-only col" style={{ flex: 1, maxWidth: 420, gap: 14, position: 'sticky', top: 22 }}>
          <div className="card">
            <Eyebrow c="var(--lock)">TODAY'S EARS</Eyebrow>
            <div style={{ fontSize: 15, fontWeight: 700, marginTop: 6 }}>{earsDone ? 'Done for today.' : `Your weakest right now: ${EARS_NAMES[weakest].toLowerCase()}.`}</div>
            <div style={{ marginTop: 12 }}>{earsDone ? <Key size="sm" disabled>DONE</Key> : <Key size="sm" onClick={() => start(ears)}>TRAIN IT</Key>}</div>
          </div>
          <div className="card small muted">Tap any lesson on the path to see what it is and start it.</div>
        </div>
      </div>

      {help && (
        <Sheet onClose={() => setHelp(false)}>
          <h2 className="h2">HOW LESSONS WORK</h2>
          <div className="col small" style={{ marginTop: 14, gap: 10 }}>
            <div><b>Ear drills</b> play two records and ask a question. Listen, answer, hear why.</div>
            <div><b>Mix lessons</b> put you on the deck. Drop B on the one, match the speed with the pitch fader, nudge it into place, then hit LOCK IT IN and hold it.</div>
            <div><b>Three new lessons a day</b> on the free plan. Replays, Today's ears and the Daily Wreck never count. Residents have no cap.</div>
            <div><b>Know it already?</b> Skip the lesson you're on. You won't get its XP.</div>
            <div><b>On a laptop:</b> Space drops, ↑ ↓ move the fader, ← → drag and push, Enter locks.</div>
          </div>
          <div style={{ marginTop: 18 }}><Key onClick={() => setHelp(false)}>GOT IT</Key></div>
        </Sheet>
      )}
    </div>
  )
}

/** Tap a node, get this: what it is, what you'll earn, START and SKIP (Duolingo's lesson popover). */
function LessonPop({ l, s, colour, arrowX, start, onResident, close }: { l: Lesson; s: Save; colour: string; arrowX: number; start: (l: Lesson) => void; onResident: () => void; close: () => void }) {
  const [skipArm, setSkipArm] = useState(false)
  const passed = s.passed.includes(l.id)
  const open = isOpen(s, l)
  const allowed = store.canStart(l.id)
  const cur = !passed && open
  const xp = passed ? 10 : 25
  const chips = l.drill ? [`${l.hold} rounds`, `${l.pass} to pass`, '~1 min'] : [`Hold ${l.hold} beats`, `${l.pass} to pass`, ...(l.clock ? [`${l.clock}s clock`] : [])]
  return (
    <div className="lesson-pop fade-in" style={{ ['--cc' as any]: colour, ['--ax' as any]: `${arrowX}px` }} role="dialog" aria-label={l.title}>
      <div className="row" style={{ justifyContent: 'space-between', alignItems: 'flex-start' }}>
        <div className="grow">
          <div className="mono" style={{ opacity: 0.7 }}>{l.drill ? 'EAR DRILL' : 'ON THE DECK'} · LESSON {lessonNo(l)}</div>
          <div style={{ fontFamily: 'var(--ws)', fontWeight: 900, fontSize: 24, lineHeight: 1, marginTop: 4 }}>{l.title}</div>
        </div>
        <span className="pop-xp">{Icon.bolt}{xp} XP</span>
      </div>
      <div className="small" style={{ marginTop: 8, fontWeight: 500 }}>{l.intro}</div>
      <div className="row" style={{ gap: 6, marginTop: 10, flexWrap: 'wrap' }}>{chips.map(c => <span className="pop-chip" key={c}>{c}</span>)}</div>
      {passed && ON_DECKS[l.id] && <div className="small" style={{ marginTop: 10, fontWeight: 600 }}>On real decks: {ON_DECKS[l.id]}</div>}
      <div style={{ marginTop: 14 }}>
        {!open ? <Key size="lg" disabled>PASS THE ONES BEFORE IT</Key>
          : !allowed ? <>
              <Key size="lg" disabled>3 NEW A DAY · BACK TOMORROW</Key>
              <button className="text-btn" style={{ color: 'var(--bg)' }} onClick={onResident}>RESIDENTS HAVE NO CAP →</button>
            </>
          : <Key size="lg" className="pop-key" onClick={() => start(l)}>{passed ? 'REPLAY' : 'START'}&nbsp;<span style={{ opacity: 0.7 }}>+{xp} XP</span></Key>}
        {cur && allowed && <button className="text-btn" style={{ color: 'var(--bg)' }} onClick={() => {
          if (!skipArm) { setSkipArm(true); return }
          store.pass(l.id); toast('Skipped. On to the next one.'); close()
        }}>{skipArm ? 'TAP AGAIN TO SKIP · NO XP' : 'SKIP'}</button>}
      </div>
    </div>
  )
}
