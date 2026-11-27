import { useEffect, useRef, useState } from 'react'
import type { PointerEvent as ReactPointerEvent } from 'react'
import { zodResolver } from '@hookform/resolvers/zod'
import { toBlob } from 'html-to-image'
import { ArrowRight, Check, CheckCircle2, LoaderCircle, RotateCcw, UserRound } from 'lucide-react'
import { useForm } from 'react-hook-form'
import { useSearchParams } from 'react-router-dom'
import { z } from 'zod'
import { Brand } from '../components/Brand'
import { ErrorNotice } from '../components/Feedback'
import instagramQr from '../assets/gtec-instagram-qr.jpg'
import { errorMessage } from '../lib/error-message'
import { getSubmissionToken, submitGconRegistration } from '../lib/registrations'
import type { getPublicForm } from '../lib/registrations'

const destinations = [
  { code: 'UK', airport: 'LON', name: 'United Kingdom', flag: '🇬🇧', note: 'High Visa Rate' },
  { code: 'DE', airport: 'BER', name: 'Germany', flag: '🇩🇪', note: 'Low/No Tuition' },
  { code: 'IE', airport: 'DUB', name: 'Ireland', flag: '🇮🇪', note: 'Tech HQ Hub' },
  { code: 'CA', airport: 'YYZ', name: 'Canada', flag: '🇨🇦', note: 'Post-Study Work' },
  { code: 'AU', airport: 'SYD', name: 'Australia', flag: '🇦🇺', note: 'High Salary' },
  { code: 'EU', airport: 'EUR', name: 'Europe / Undecided', flag: '🇪🇺', note: 'Explore Options' },
]

const statuses = [
  { value: 'Final Year Student', label: 'Final Year' },
  { value: 'Graduated', label: 'Graduated' },
  { value: 'Working Professional', label: 'Working' },
]

const intakes = ['May 2027', 'Sept 2027', 'Jan 2028']

const passengerSchema = z.object({
  full_name: z.string().trim().min(2, 'Enter your full name'),
  whatsapp_number: z.string().regex(/^[6-9]\d{9}$/, 'Enter a valid 10-digit Indian mobile number'),
})

type PassengerValues = z.infer<typeof passengerSchema>
type Destination = (typeof destinations)[number]
type PublicForm = NonNullable<Awaited<ReturnType<typeof getPublicForm>>>

export function GconBoardingPass({ form }: { form: PublicForm }) {
  const [searchParams] = useSearchParams()
  const [step, setStep] = useState(1)
  const [destination, setDestination] = useState<Destination | null>(null)
  const [status, setStatus] = useState('')
  const [intake, setIntake] = useState('')
  const [selectedPrize, setSelectedPrize] = useState('')
  const [passId, setPassId] = useState('')
  const [passengerName, setPassengerName] = useState('')
  const [registrationId, setRegistrationId] = useState('')
  const [scratchUnlocked, setScratchUnlocked] = useState(false)
  const [scratchPercent, setScratchPercent] = useState(0)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [error, setError] = useState('')
  const scratchCanvas = useRef<HTMLCanvasElement>(null)
  const scratchContext = useRef<CanvasRenderingContext2D | null>(null)
  const passStep = useRef<HTMLElement>(null)
  const isScratching = useRef(false)
  const confettiCanvas = useRef<HTMLCanvasElement>(null)
  const {
    register,
    handleSubmit,
    reset: resetPassenger,
    formState: { errors },
  } = useForm<PassengerValues>({ resolver: zodResolver(passengerSchema) })

  useEffect(() => {
    if (step !== 3) return
    const canvas = scratchCanvas.current
    const context = canvas?.getContext('2d')
    if (!canvas || !context) return
    scratchContext.current = context

    const drawFoil = () => {
      const bounds = canvas.getBoundingClientRect()
      if (!bounds.width || !bounds.height) return
      const ratio = window.devicePixelRatio || 1
      canvas.width = Math.round(bounds.width * ratio)
      canvas.height = Math.round(bounds.height * ratio)
      context.setTransform(ratio, 0, 0, ratio, 0, 0)
      const gradient = context.createLinearGradient(0, 0, bounds.width, bounds.height)
      gradient.addColorStop(0, '#075985')
      gradient.addColorStop(0.3, '#0B91C5')
      gradient.addColorStop(0.5, '#7DD3FC')
      gradient.addColorStop(0.7, '#0B91C5')
      gradient.addColorStop(1, '#075985')
      context.globalCompositeOperation = 'source-over'
      context.fillStyle = gradient
      context.fillRect(0, 0, bounds.width, bounds.height)
      context.fillStyle = 'rgba(255,255,255,.15)'
      for (let x = 0; x < bounds.width; x += 12) {
        for (let y = 0; y < bounds.height; y += 12) {
          context.beginPath()
          context.arc(x, y, 2, 0, Math.PI * 2)
          context.fill()
        }
      }
      context.fillStyle = '#FFFFFF'
      context.font = 'bold 13px Inter, sans-serif'
      context.textAlign = 'center'
      context.fillText('✨ SCRATCH WITH THUMB HERE ✨', bounds.width / 2, bounds.height / 2 + 5)
    }

    drawFoil()
    const observer = new ResizeObserver(drawFoil)
    observer.observe(canvas)
    return () => {
      observer.disconnect()
      scratchContext.current = null
      isScratching.current = false
    }
  }, [step])

  useEffect(() => {
    if (!scratchUnlocked) return
    const canvas = confettiCanvas.current
    const context = canvas?.getContext('2d')
    if (!canvas || !context) return
    const ratio = window.devicePixelRatio || 1
    canvas.width = window.innerWidth * ratio
    canvas.height = window.innerHeight * ratio
    context.setTransform(ratio, 0, 0, ratio, 0, 0)
    const colors = ['#0B91C5', '#075985', '#7DD3FC', '#E8F7FC', '#10B981']
    const particles = Array.from({ length: 70 }, () => ({
      x: window.innerWidth / 2,
      y: window.innerHeight / 2,
      vx: (Math.random() - 0.5) * 12,
      vy: (Math.random() - 0.7) * 14,
      size: Math.random() * 8 + 4,
      color: colors[Math.floor(Math.random() * colors.length)],
      rotation: Math.random() * 360,
      rotationSpeed: (Math.random() - 0.5) * 10,
    }))
    let startTime = 0
    let animationFrame = 0
    const animate = (time: number) => {
      if (!startTime) startTime = time
      if (time - startTime > 2500) {
        context.clearRect(0, 0, window.innerWidth, window.innerHeight)
        return
      }
      context.clearRect(0, 0, window.innerWidth, window.innerHeight)
      particles.forEach((particle) => {
        particle.x += particle.vx
        particle.y += particle.vy
        particle.vy += 0.3
        particle.rotation += particle.rotationSpeed
        context.save()
        context.translate(particle.x, particle.y)
        context.rotate((particle.rotation * Math.PI) / 180)
        context.fillStyle = particle.color
        context.fillRect(-particle.size / 2, -particle.size / 2, particle.size, particle.size)
        context.restore()
      })
      animationFrame = requestAnimationFrame(animate)
    }
    animationFrame = requestAnimationFrame(animate)
    return () => cancelAnimationFrame(animationFrame)
  }, [scratchUnlocked])

  function scratch(event: ReactPointerEvent<HTMLCanvasElement>) {
    const canvas = event.currentTarget
    const context = scratchContext.current
    if (!isScratching.current || scratchUnlocked || !context) return
    const bounds = canvas.getBoundingClientRect()
    context.globalCompositeOperation = 'destination-out'
    context.beginPath()
    context.arc(event.clientX - bounds.left, event.clientY - bounds.top, 24, 0, Math.PI * 2)
    context.fill()
    context.globalCompositeOperation = 'source-over'
    const pixels = context.getImageData(0, 0, canvas.width, canvas.height).data
    let transparent = 0
    let sampled = 0
    for (let index = 3; index < pixels.length; index += 16) {
      sampled += 1
      if (pixels[index] === 0) transparent += 1
    }
    const percentage = Math.round((transparent / sampled) * 100)
    setScratchPercent(percentage)
    if (percentage >= 35) revealScratch()
  }

  function revealScratch() {
    if (scratchUnlocked) return
    setScratchUnlocked(true)
    setScratchPercent(100)
  }

  async function saveRegistration(values: PassengerValues) {
    if (!destination || !status || !intake || isSubmitting) return
    setIsSubmitting(true)
    setError('')
    try {
      const saved = await submitGconRegistration(
        form.slug,
        {
          destination: destination.name,
          status,
          intake,
          full_name: values.full_name.trim(),
          whatsapp_number: values.whatsapp_number,
        },
        searchParams.get('source') || 'direct',
        getSubmissionToken(form.slug, 'gcon-2026'),
      )
      const savedDestination = destinations.find((item) => item.name === saved.destination && item.airport === saved.destinationCode)
      if (!savedDestination) throw new Error('The saved destination is not recognized.')
      setDestination(savedDestination)
      setStatus(saved.status)
      setIntake(saved.intake)
      setPassengerName(saved.fullName)
      setPassId(saved.passId)
      setSelectedPrize(saved.prize)
      setRegistrationId(saved.id)
      setStep(3)
    } catch (cause) {
      setError(errorMessage(cause, 'Your registration could not be submitted. Please try again.'))
    } finally {
      setIsSubmitting(false)
    }
  }

  function resetFlow() {
    if (isSubmitting) return
    if (registrationId && !window.confirm('Start a new G-CON registration? Your submitted registration will remain saved.')) return
    if (registrationId) sessionStorage.removeItem(`gtec-submit:gcon-2026:${form.slug}`)
    setStep(1)
    setDestination(null)
    setStatus('')
    setIntake('')
    setSelectedPrize('')
    setPassId('')
    setPassengerName('')
    setRegistrationId('')
    setScratchUnlocked(false)
    setScratchPercent(0)
    setError('')
    resetPassenger()
  }

  async function downloadPass() {
    setError('')
    try {
      const element = passStep.current
      if (!element) throw new Error('Unable to prepare the boarding pass image.')
      const blob = await toBlob(element, {
        backgroundColor: '#ffffff',
        cacheBust: true,
        filter: (node) => !(node instanceof HTMLElement && (
          node.classList.contains('gcon-pass-actions') || node.classList.contains('error-notice')
        )),
        pixelRatio: 2,
        style: { animation: 'none', transform: 'none' },
      })
      if (!blob) throw new Error('The boarding pass image could not be created.')
      const url = URL.createObjectURL(blob)
      const anchor = document.createElement('a')
      anchor.href = url
      anchor.download = `G-CON-BoardingPass-${passId}.png`
      anchor.click()
      window.setTimeout(() => URL.revokeObjectURL(url), 1000)
    } catch (cause) {
      setError(errorMessage(cause, 'Unable to download your boarding pass.'))
    }
  }

  const isScholarshipPrize = selectedPrize === '₹50 Lakh Scholarship Pool Offer'
  const stepTitles = ['Your Study Goals', 'Passenger Details', 'Scratch & Win Perk', 'Your Boarding Pass']

  return (
    <div className="gcon-viewport">
      <div className="gcon-frame">
        <canvas ref={confettiCanvas} className="gcon-confetti" aria-hidden="true" />
        <header className="gcon-header">
          <div className="gcon-brand-row">
            <Brand />
            <button type="button" className="icon-button gcon-reset" title="Restart Experience" onClick={resetFlow} disabled={isSubmitting}>
              <RotateCcw size={15} />
            </button>
          </div>
          <div className="gcon-progress">
            <div className="gcon-progress-label"><span>Step {step}: {stepTitles[step - 1]}</span><span>{step} / 4</span></div>
            <div className="gcon-progress-track"><div style={{ width: `${step * 25}%` }} /></div>
          </div>
        </header>

        <main className="gcon-content">
          {step === 1 && (
            <section className="gcon-step gcon-step-goals">
              <section className="gcon-select-group">
                <label className="gcon-select-label"><span>1. Select Target Destination</span><small>Tap to pick</small></label>
                <div className="gcon-destination-grid">
                  {destinations.map((item) => (
                    <button
                      type="button"
                      key={item.code}
                      aria-pressed={destination?.code === item.code}
                      className={`gcon-destination ${destination?.code === item.code ? 'selected' : ''}`}
                      onClick={() => setDestination(item)}
                    >
                      <span className="gcon-destination-flag">{item.flag}</span>
                      <span className="gcon-destination-copy"><strong>{item.name}</strong><small>{item.airport} · {item.note}</small></span>
                      <span className="gcon-check"><Check size={13} /></span>
                    </button>
                  ))}
                </div>
              </section>

              <section className="gcon-select-group">
                <label className="gcon-select-label">2. Current Status</label>
                <div className="gcon-pill-grid">
                  {statuses.map((item) => (
                    <button type="button" key={item.value} aria-pressed={status === item.value} className={`gcon-pill ${status === item.value ? 'selected' : ''}`} onClick={() => setStatus(item.value)}>
                      {item.label}
                    </button>
                  ))}
                </div>
              </section>

              <section className="gcon-select-group">
                <label className="gcon-select-label">3. Target Intake</label>
                <div className="gcon-pill-grid">
                  {intakes.map((item) => (
                    <button type="button" key={item} aria-pressed={intake === item} className={`gcon-pill gcon-intake ${intake === item ? 'selected' : ''}`} onClick={() => setIntake(item)}>
                      {item}
                    </button>
                  ))}
                </div>
              </section>

              <button type="button" className="gcon-button gcon-button-amber" disabled={!destination || !status || !intake} onClick={() => { setError(''); setStep(2) }}>
                Continue to Boarding Pass <ArrowRight size={16} />
              </button>
            </section>
          )}

          {step === 2 && (
            <section className="gcon-step">
              <div className="gcon-contact-intro">
                <div className="gcon-user-icon"><UserRound size={23} /></div>
                <h2>Your Details</h2>
                <p>Complete your registration for a chance to win the <b>₹50 lakh scholarship</b> and receive your boarding pass.</p>
              </div>
              {error && <ErrorNotice message={error} />}
              <form className="gcon-contact-card" onSubmit={handleSubmit(saveRegistration)} noValidate>
                <label className="gcon-field">
                  <span>Full Name <b>*</b></span>
                  <input autoComplete="name" placeholder="e.g. Muhammed Rahul" {...register('full_name')} aria-invalid={Boolean(errors.full_name)} />
                  {errors.full_name && <small className="gcon-field-error">{errors.full_name.message}</small>}
                </label>
                <label className="gcon-field">
                  <span>WhatsApp Number <b>*</b></span>
                  <span className="gcon-phone-control"><i>+91</i><input type="tel" inputMode="numeric" autoComplete="tel-national" maxLength={10} pattern="[0-9]{10}" placeholder="10-digit mobile number" {...register('whatsapp_number')} aria-invalid={Boolean(errors.whatsapp_number)} /></span>
                  <small className="gcon-help">We’ll send your Scholarship Pass copy directly to this WhatsApp.</small>
                  {errors.whatsapp_number && <small className="gcon-field-error">{errors.whatsapp_number.message}</small>}
                </label>
                <button type="submit" className="gcon-button gcon-button-amber" disabled={isSubmitting || !destination || !status || !intake}>
                  {isSubmitting ? <><LoaderCircle className="animate-spin" size={16} /> Saving registration…</> : <>Unlock Mystery Perk &amp; Boarding Pass <ArrowRight size={16} /></>}
                </button>
              </form>
            </section>
          )}

          {step === 3 && (
            <section className="gcon-step gcon-scratch-step">
              <div className="gcon-scratch-heading">
                <span className="gcon-perk-badge">G-CON Mystery Perk Unlocked</span>
                <h2>Scratch &amp; Reveal Your Reward!</h2>
                <p>Scratch the card to reveal your coupon.</p>
              </div>
              <div className={`gcon-scratch-card ${isScholarshipPrize ? 'gcon-scratch-card-grand-prize' : ''}`}>
                <div className={`gcon-prize-underlay ${isScholarshipPrize ? 'gcon-prize-underlay-grand-prize' : ''}`}>
                  <span className={`gcon-gift-icon ${isScholarshipPrize ? 'gcon-gift-icon-grand-prize' : ''}`}>
                    {isScholarshipPrize ? '🏆' : '🎁'}
                  </span>
                  {isScholarshipPrize && <span className="gcon-grand-prize-badge">GRAND PRIZE</span>}
                  <small>CONGRATULATIONS!</small>
                  <strong>{selectedPrize}</strong>
                  <p>Show this coupon at the G-TEC booth to claim your prize.</p>
                </div>
                <canvas
                  ref={scratchCanvas}
                  className={`gcon-scratch-canvas ${scratchUnlocked ? 'is-revealed' : ''}`}
                  aria-label="Scratch the foil to reveal your reward"
                  onPointerDown={(event) => {
                    if (scratchUnlocked) return
                    isScratching.current = true
                    event.currentTarget.setPointerCapture(event.pointerId)
                    scratch(event)
                  }}
                  onPointerMove={scratch}
                  onPointerUp={() => { isScratching.current = false }}
                  onPointerCancel={() => { isScratching.current = false }}
                />
              </div>
              <div className="gcon-scratch-status">Scratched: <strong>{scratchPercent}%</strong></div>
              <button type="button" className="gcon-reveal-link" onClick={revealScratch}>Having trouble? Tap to reveal instantly</button>
              <button type="button" className="gcon-button gcon-button-green" disabled={!scratchUnlocked} onClick={() => setStep(4)}>
                Claim My Global Boarding Pass <ArrowRight size={16} />
              </button>
            </section>
          )}

          {step === 4 && destination && (
            <section ref={passStep} className="gcon-step gcon-pass-step">
              <div className="gcon-pass-heading">
                <span><CheckCircle2 size={15} /> SCHOLARSHIP BOARDING PASS ISSUED</span>
                <h2>You’re All Set for G-CON!</h2>
                <p>Save your digital pass below or visit the G-TEC Global Campus booth.</p>
              </div>
              {error && <ErrorNotice message={error} />}
              <BoardingPass
                destination={destination}
                intake={intake}
                status={status}
                passId={passId}
                prize={selectedPrize}
                passengerName={passengerName}
              />
              <div className="gcon-pass-actions">
                <button type="button" className="gcon-button gcon-button-download" onClick={() => void downloadPass()}>
                  <DownloadIcon /> Download Boarding Pass (Save to Photos)
                </button>
              </div>
              <aside className="gcon-connect-card" aria-label="Connect with G-TEC Global Campus">
                <div className="gcon-instagram-heading">
                  <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="5" /><circle cx="12" cy="12" r="4" /><circle cx="17.5" cy="6.5" r=".5" /></svg>
                  <strong>Instagram</strong>
                </div>
                <div className="gcon-instagram-qr">
                  <img src={instagramQr} alt="Instagram QR code for @GTEC_GLOBAL_CAMPUS" />
                </div>
                <div className="gcon-connect-details">
                  <strong>@GTEC_GLOBAL_CAMPUS</strong>
                  <span>Scan the QR code to follow us</span>
                  <a href="tel:+917902233944">+91 7902233944</a>
                  <a href="https://gtecglobalcampus.com/" target="_blank" rel="noreferrer">gtecglobalcampus.com</a>
                </div>
              </aside>
            </section>
          )}
        </main>

        <footer className="gcon-footer">
          <span>G-TEC Global Campus · G-CON 2026</span>
        </footer>

      </div>
    </div>
  )
}

function BoardingPass({
  destination,
  intake,
  status,
  passId,
  prize,
  passengerName,
}: {
  destination: Destination
  intake: string
  status: string
  passId: string
  prize: string
  passengerName: string
}) {
  return (
    <article className="gcon-boarding-pass">
      <div className="gcon-pass-top">
        <Brand compact />
        <b>PRIORITY BOARDING</b>
      </div>
      <div className="gcon-pass-route">
        <div><small>ORIGIN</small><strong>CCJ</strong><span>Kozhikode (G-CON)</span></div>
        <div className="gcon-route-center"><small>DIRECT FLIGHT</small><div><i />✈<i /></div><span>INTAKE: {intake.toUpperCase()}</span></div>
        <div className="gcon-destination-end"><small>DESTINATION</small><strong>{destination.airport}</strong><span>{destination.name}</span></div>
      </div>
      <div className="gcon-pass-details">
        <div><small>PASSENGER NAME</small><strong>{passengerName.toUpperCase()}</strong></div>
        <div><small>PASS ID</small><strong className="gcon-pass-id">{passId}</strong></div>
        <div><small>QUALIFICATION</small><strong>{status}</strong></div>
        <div><small>EVENT</small><strong className="gcon-scholarship">G-CON 2026</strong></div>
      </div>
      <div className="gcon-perk-box"><span>🎟️</span><div><small>UNLOCKED BOOTH PERK</small><strong>{prize}</strong></div></div>
      <div className="gcon-barcode" aria-hidden="true" />
      <p className="gcon-pass-footer">G-TEC GLOBAL CAMPUS · DEC 14 KOZHIKODE</p>
    </article>
  )
}

function DownloadIcon() {
  return <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4-4 4m0 0-4-4m4 4V4" /></svg>
}

