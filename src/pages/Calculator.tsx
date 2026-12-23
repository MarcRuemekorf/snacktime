import { ChevronLeft } from 'lucide-react'
import { type ReactNode, useEffect, useState } from 'react'
import { Navigate, useLocation, useNavigate, useParams } from 'react-router-dom'
import { SwitchOption } from '../components/AmountSheet'
import { RadioList } from '../components/RadioList'
import { useToast } from '../components/useToast'
import { getLatestWeight, updateProfile } from '../lib/api'
import {
  type Body,
  canLose,
  DATE_MAX_WEEKS,
  type DailyLife,
  durationText,
  effectivePaceKg,
  FLOOR_KCAL,
  formatKg,
  type Goal,
  goalKcal,
  macros,
  maintenance,
  type Pace,
  type Sex,
  validAge,
  validGoal,
  validHeight,
  validTarget,
  validWeight,
  type Workouts,
  weeksTo,
} from '../lib/calculator'
import { addDays, fullDate, today } from '../lib/dates'
import { fmtInput, fmtThousands, parseNumber } from '../lib/nutrition'
import { useProfile } from '../lib/profileContext'
import type { Profile } from '../lib/types'

/** What someone filled in, as typed: the number fields stay text until they're used. */
interface Answers {
  sex: Sex
  age: string
  height: string
  weight: string
  dailyLife: DailyLife
  workouts: Workouts
  goal: Goal
  target: string
  pace: Pace
}

const DAILY_LIFE = [
  { value: 'sitting', title: 'Mostly sitting', description: 'Desk job, studying, driving' },
  { value: 'feet', title: 'On your feet', description: 'Shop, teaching, lots of walking' },
  { value: 'physical', title: 'Physical work', description: 'Construction, nursing, warehouse' },
] as const

const WORKOUTS: { value: Workouts; label: string }[] = [
  { value: '0', label: '0' },
  { value: '1-2', label: '1–2' },
  { value: '3-4', label: '3–4' },
  { value: '5+', label: '5+' },
]

const GOALS: { value: Goal; label: string }[] = [
  { value: 'lose', label: 'Lose' },
  { value: 'maintain', label: 'Maintain' },
  { value: 'gain', label: 'Gain' },
]

const PACES: { value: Pace; title: string }[] = [
  { value: 'easy', title: 'Easy' },
  { value: 'steady', title: 'Steady' },
  { value: 'fast', title: 'Fast' },
]

/** Only accepts a stored value that is one of the choices, so an odd row can't break the page. */
function oneOf<T extends string>(value: string | null, choices: readonly T[], fallback: T): T {
  return choices.includes(value as T) ? (value as T) : fallback
}

/** Starts from the answers saved last time, or from the design's defaults. */
function initialAnswers(profile: Profile): Answers {
  const year = new Date().getFullYear()
  const number = (value: number | null) => (value == null ? '' : fmtInput(value))
  return {
    sex: oneOf(profile.calc_sex, ['male', 'female'], 'male'),
    age: profile.calc_birth_year == null ? '' : String(year - profile.calc_birth_year),
    height: number(profile.calc_height_cm),
    weight: number(profile.calc_weight_kg),
    dailyLife: oneOf(profile.calc_daily_life, ['sitting', 'feet', 'physical'], 'sitting'),
    workouts: oneOf(profile.calc_workouts, ['0', '1-2', '3-4', '5+'], '3-4'),
    goal: oneOf(profile.calc_goal, ['lose', 'maintain', 'gain'], 'lose'),
    target: number(profile.calc_target_kg),
    pace: oneOf(profile.calc_pace, ['easy', 'steady', 'fast'], 'steady'),
  }
}

/** Step 1's answers as numbers, or null while any of them isn't valid yet. */
function bodyOf(answers: Answers): Body | null {
  const age = parseNumber(answers.age)
  const heightCm = parseNumber(answers.height)
  const weightKg = parseNumber(answers.weight)
  if (!validAge(age) || !validHeight(heightCm) || !validWeight(weightKg)) return null
  return { sex: answers.sex, age, heightCm, weightKg, dailyLife: answers.dailyLife, workouts: answers.workouts }
}

/** The navigation state that marks a page as reached from inside the calculator (or Settings). */
const FROM_APP = { fromApp: true }

export default function Calculator() {
  const { step } = useParams()
  const { profile } = useProfile()
  const [answers, setAnswers] = useState(() => initialAnswers(profile))
  const navigate = useNavigate()
  const location = useLocation()

  // Each step starts at the top, as a new page would.
  // biome-ignore lint/correctness/useExhaustiveDependencies: runs on purpose whenever the step changes
  useEffect(() => {
    window.scrollTo(0, 0)
  }, [step])

  // Your latest weigh-in beats the weight the last plan started from, unless you've typed one already.
  const planWeight = profile.calc_weight_kg
  useEffect(() => {
    let current = true
    getLatestWeight()
      .then((latest) => {
        if (!current || !latest) return
        const untouched = planWeight == null ? '' : fmtInput(planWeight)
        setAnswers((a) => (a.weight === untouched ? { ...a, weight: fmtInput(Number(latest.kg)) } : a))
      })
      .catch(console.error)
    return () => {
      current = false
    }
  }, [planWeight])

  const update = (patch: Partial<Answers>) => setAnswers((current) => ({ ...current, ...patch }))
  const body = bodyOf(answers)
  const target = parseNumber(answers.target)
  const goalReady = body != null && validGoal(body, answers.goal, target)

  // Going forward adds a history entry, so the phone's Back goes back a step.
  const forward = (to: number) => navigate(`/settings/calculator/${to}`, { state: FROM_APP })
  // Back returns to where you came from. Opened directly (a bookmark, a reload), there's no
  // such page in the history, so go to the step before instead of leaving the app.
  const back = () => {
    if ((location.state as typeof FROM_APP | null)?.fromApp) navigate(-1)
    else navigate(step === '3' ? '/settings/calculator/2' : step === '2' ? '/settings/calculator/1' : '/settings')
  }

  if (step === '1')
    return <AboutYou answers={answers} update={update} ready={body != null} onBack={back} onNext={() => forward(2)} />
  if (step === '2' && body)
    return (
      <YourGoal
        answers={answers}
        body={body}
        update={update}
        ready={goalReady}
        onBack={back}
        onNext={() => forward(3)}
      />
    )
  if (step === '3' && body && goalReady) return <YourTargets answers={answers} body={body} onBack={back} />
  // Step 3 without a goal that makes a plan goes back to the goal.
  if (step === '3' && body) return <Navigate to="/settings/calculator/2" replace />
  // A later step without the answers it needs (or an unknown step) starts at the beginning.
  return <Navigate to="/settings/calculator/1" replace />
}

function Page({
  step,
  title,
  onBack,
  children,
}: {
  step: number
  title: string
  onBack: () => void
  children: ReactNode
}) {
  return (
    <div className="calc">
      <header className="calc-header">
        <button type="button" className="calc-back" aria-label="Back" onClick={onBack}>
          <ChevronLeft size="1.25rem" />
        </button>
        <span className="calc-step">Step {step} of 3</span>
      </header>
      <h1 className="calc-title">{title}</h1>
      {children}
    </div>
  )
}

function SectionLabel({ children }: { children: ReactNode }) {
  return <span className="eyebrow calc-label">{children}</span>
}

function NumberCard({
  label,
  unit,
  value,
  decimal = false,
  onChange,
}: {
  label: string
  unit: string
  value: string
  decimal?: boolean
  onChange: (value: string) => void
}) {
  return (
    <label className="calc-number">
      <span className="calc-number-label">{label}</span>
      <span className="calc-number-value">
        <input inputMode={decimal ? 'decimal' : 'numeric'} value={value} onChange={(e) => onChange(e.target.value)} />
        <span className="calc-number-unit">{unit}</span>
      </span>
    </label>
  )
}

function AboutYou({
  answers,
  update,
  ready,
  onBack,
  onNext,
}: {
  answers: Answers
  update: (patch: Partial<Answers>) => void
  ready: boolean
  onBack: () => void
  onNext: () => void
}) {
  return (
    <Page step={1} title="About you" onBack={onBack}>
      <div className="switch switch-on-page" role="radiogroup" aria-label="Sex">
        <SwitchOption label="Male" checked={answers.sex === 'male'} onClick={() => update({ sex: 'male' })} />
        <SwitchOption label="Female" checked={answers.sex === 'female'} onClick={() => update({ sex: 'female' })} />
      </div>
      <div className="calc-numbers">
        <NumberCard label="Age" unit="yr" value={answers.age} onChange={(age) => update({ age })} />
        <NumberCard label="Height" unit="cm" decimal value={answers.height} onChange={(height) => update({ height })} />
        <NumberCard label="Weight" unit="kg" decimal value={answers.weight} onChange={(weight) => update({ weight })} />
      </div>

      <SectionLabel>Your daily life</SectionLabel>
      <RadioList
        label="Your daily life"
        options={[...DAILY_LIFE]}
        value={answers.dailyLife}
        onChange={(dailyLife) => update({ dailyLife })}
      />

      <SectionLabel>Workouts per week</SectionLabel>
      <div className="switch switch-on-page" role="radiogroup" aria-label="Workouts per week">
        {WORKOUTS.map((option) => (
          <SwitchOption
            key={option.value}
            label={option.label}
            checked={answers.workouts === option.value}
            onClick={() => update({ workouts: option.value })}
          />
        ))}
      </div>
      <p className="calc-note">A workout is about 45 minutes of sport or training that gets you out of breath.</p>

      <button type="button" className="primary calc-next" disabled={!ready} onClick={onNext}>
        Next: your goal
      </button>
    </Page>
  )
}

function YourGoal({
  answers,
  body,
  update,
  ready,
  onBack,
  onNext,
}: {
  answers: Answers
  body: Body
  update: (patch: Partial<Answers>) => void
  ready: boolean
  onBack: () => void
  onNext: () => void
}) {
  const kcal = maintenance(body)
  const weight = formatKg(body.weightKg)
  const target = parseNumber(answers.target)
  const { goal } = answers
  const hasTarget = goal !== 'maintain' && validTarget(goal, body.weightKg, target)
  const floor = FLOOR_KCAL[body.sex]
  const noPlan = goal === 'lose' && !canLose(body)

  let targetLine = ''
  if (noPlan) {
    targetLine = `Your maintenance is under ${fmtThousands(floor)} kcal, the lowest we suggest, so we can't plan weight loss. Try Maintain.`
  } else if (goal !== 'maintain') {
    const side = goal === 'lose' ? 'below' : 'above'
    targetLine = hasTarget
      ? `${formatKg(Math.abs(target - body.weightKg))} kg ${side} your ${weight} kg now`
      : `Enter a weight ${side} your ${weight} kg now`
  }
  // Each pace's daily goal, after the floor.
  const paceRows = PACES.map((pace) => ({ ...pace, ...goalKcal(kcal, body.sex, goal, pace.value) }))

  return (
    <Page step={2} title="Your goal" onBack={onBack}>
      <section className="calc-hero">
        <span className="calc-hero-label">Maintenance</span>
        <span className="calc-hero-value calc-hero-value-56">
          {fmtThousands(kcal)}
          <span className="calc-hero-unit">kcal</span>
        </span>
        <p className="calc-hero-note">
          What you burn on an average day. An estimate; it gets better once you log your weight.
        </p>
      </section>

      <div className="switch switch-on-page" role="radiogroup" aria-label="Goal">
        {GOALS.map((option) => (
          <SwitchOption
            key={option.value}
            label={option.label}
            checked={goal === option.value}
            onClick={() => update({ goal: option.value })}
          />
        ))}
      </div>

      {goal !== 'maintain' && (
        <>
          <label className="calc-target">
            <span className="calc-target-text">
              <span className="calc-target-label">Target weight</span>
              <span className="calc-target-line">{targetLine}</span>
            </span>
            <span className="calc-target-value">
              <input inputMode="decimal" value={answers.target} onChange={(e) => update({ target: e.target.value })} />
              <span className="calc-target-unit">kg</span>
            </span>
          </label>

          {!noPlan && (
            <>
              <SectionLabel>How fast</SectionLabel>
              <RadioList
                label="How fast"
                options={paceRows.map((row) => {
                  const perWeek = `${formatKg(effectivePaceKg(kcal, row.kcal))} kg per week`
                  const weeks = hasTarget ? ` · ${durationText(weeksTo(body.weightKg, target, kcal, row.kcal))}` : ''
                  return {
                    value: row.value,
                    title: row.title,
                    description: perWeek + weeks,
                    aside: `${fmtThousands(row.kcal)} kcal`,
                  }
                })}
                value={answers.pace}
                onChange={(pace) => update({ pace })}
              />
              <p className="calc-note">Faster means fewer calories per day. Steady is the easiest to keep up.</p>
              {paceRows.some((row) => row.capped) && (
                <p className="calc-note">Capped at {fmtThousands(floor)} kcal, the lowest we suggest.</p>
              )}
            </>
          )}
        </>
      )}

      <button type="button" className="primary calc-next" disabled={!ready} onClick={onNext}>
        See my targets
      </button>
    </Page>
  )
}

function YourTargets({ answers, body, onBack }: { answers: Answers; body: Body; onBack: () => void }) {
  const { profile, reloadProfile } = useProfile()
  const navigate = useNavigate()
  const [toast, showToast] = useToast()
  const [saving, setSaving] = useState(false)

  const { goal, pace } = answers
  const target = parseNumber(answers.target)
  const base = maintenance(body)
  const goalResult = goalKcal(base, body.sex, goal, pace)
  const kcal = goalResult.kcal
  // Protein and fat follow the weight you're heading for; with Maintain that's today's weight.
  const macroWeight = goal === 'maintain' ? body.weightKg : target
  const { protein, carbs, fat } = macros(kcal, macroWeight)

  const difference = kcal - base
  const weeks = goal === 'maintain' ? 0 : weeksTo(body.weightKg, target, base, kcal)
  const heroLine =
    difference === 0
      ? 'Same as your maintenance'
      : `${fmtThousands(Math.abs(difference))} ${difference < 0 ? 'under' : 'over'} your maintenance of about ${fmtThousands(base)}`

  async function save() {
    setSaving(true)
    try {
      await updateProfile(profile.id, {
        target_kcal: kcal,
        target_protein: protein,
        target_carbs: carbs,
        target_fat: fat,
        calc_sex: body.sex,
        calc_birth_year: new Date().getFullYear() - body.age,
        calc_height_cm: body.heightCm,
        calc_weight_kg: body.weightKg,
        calc_daily_life: body.dailyLife,
        calc_workouts: body.workouts,
        calc_goal: goal,
        // With Maintain the target field may hold anything; only keep a weight that fits the checks.
        calc_target_kg: validWeight(target) ? target : null,
        calc_pace: pace,
        calc_at: today(),
      })
      await reloadProfile()
      navigate('/settings', { replace: true, state: { toast: 'Targets saved' } })
    } catch {
      setSaving(false)
      showToast("Couldn't save your targets. Try again.")
    }
  }

  return (
    <Page step={3} title="Your targets" onBack={onBack}>
      <section className="calc-hero">
        <span className="calc-hero-label">Daily goal</span>
        <span className="calc-hero-value calc-hero-value-72">
          {fmtThousands(kcal)}
          <span className="calc-hero-unit">kcal</span>
        </span>
        <p className="calc-hero-line">{heroLine}</p>
      </section>
      {goalResult.capped && <p className="calc-note">Capped at {fmtThousands(kcal)} kcal, the lowest we suggest.</p>}

      <div className="calc-macros">
        <Macro label="Protein" grams={protein} caption={`${fmtInput(1.8)} g per kg`} />
        <Macro label="Carbs" grams={carbs} caption="the rest" />
        <Macro label="Fat" grams={fat} caption={`${fmtInput(0.8)} g per kg`} />
      </div>

      <dl className="calc-summary">
        {goal === 'maintain' ? (
          <SummaryRow label="Goal" value="Maintain your weight" />
        ) : (
          <>
            <SummaryRow label="Target weight" value={`${formatKg(target)} kg`} />
            <SummaryRow label="Pace" value={`${formatKg(effectivePaceKg(base, kcal))} kg per week`} />
            {weeks <= DATE_MAX_WEEKS ? (
              <SummaryRow label="You get there around" value={fullDate(addDays(today(), weeks * 7))} />
            ) : (
              <SummaryRow label="You get there in" value={durationText(weeks)} />
            )}
          </>
        )}
      </dl>

      <p className="calc-note">
        These replace your current daily targets. You can still change any number by hand in Settings.
      </p>
      <button type="button" className="primary calc-next" disabled={saving} onClick={save}>
        Save as my targets
      </button>
      {toast}
    </Page>
  )
}

function Macro({ label, grams, caption }: { label: string; grams: number; caption: string }) {
  return (
    <div className="calc-macro">
      <span className="calc-number-label">{label}</span>
      <span className="calc-macro-value">
        {grams}
        <span className="calc-macro-unit"> g</span>
      </span>
      <span className="calc-macro-caption">{caption}</span>
    </div>
  )
}

function SummaryRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="calc-summary-row">
      <dt>{label}</dt>
      <dd>
        <strong>{value}</strong>
      </dd>
    </div>
  )
}
