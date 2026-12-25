import type { Look } from '@/lib/office/roster'

/** A small original desk character: head and shoulders, drawn from a few shapes. */
export default function Peep({ look, size = 64 }: { look: Look; size?: number }) {
  const { skin, hair, style, shirt, extra } = look
  return (
    <svg className="of-peep" width={size} height={size} viewBox="0 0 64 64" aria-hidden focusable="false">
      {style === 3 && <path d="M17 26c-3 10-2 20 1 26h28c3-6 4-16 1-26z" fill={hair} />}
      <path className="of-peep-body" d="M12 64c0-13 8-21 20-21s20 8 20 21z" fill={shirt} />
      {extra === 'blazer' && <path d="M32 43l-9 3 9 14 9-14z" fill="rgba(255,255,255,0.88)" />}
      {extra === 'blazer' && <path d="M30.5 46h3l1.2 9-2.7 4-2.7-4z" fill="rgba(15,23,42,0.75)" />}
      <rect x="28" y="36" width="8" height="9" rx="3" fill={skin} />
      <g className="of-peep-head">
        <circle cx="32" cy="25" r="13" fill={skin} />
        {style === 0 && <path d="M19 24c0-9 6-14 13-14s13 5 13 14c-3-5-8-7-13-7s-10 2-13 7z" fill={hair} />}
        {style === 1 && <path d="M19 25c-1-10 5-16 13-16s14 6 13 16c-2-6-5-8-9-9-5 3-12 3-17 9z" fill={hair} />}
        {style === 2 && <><circle cx="32" cy="9" r="5" fill={hair} /><path d="M19 25c0-9 6-14 13-14s13 5 13 14c-4-6-8-8-13-8s-9 2-13 8z" fill={hair} /></>}
        {style === 3 && <path d="M18 27c-1-11 6-17 14-17s15 6 14 17c-3-7-7-10-14-10s-11 3-14 10z" fill={hair} />}
        <circle className="of-eye" cx="27" cy="26" r="1.7" fill="#1f2937" />
        <circle className="of-eye" cx="37" cy="26" r="1.7" fill="#1f2937" />
        <path d="M28 31.5c2.5 2.2 5.5 2.2 8 0" stroke="#1f2937" strokeWidth="1.4" fill="none" strokeLinecap="round" />
        {extra === 'glasses' && <g stroke="#0f172a" strokeWidth="1.3" fill="rgba(255,255,255,0.18)"><circle cx="27" cy="26" r="4.2" /><circle cx="37" cy="26" r="4.2" /><path d="M31.2 26h1.6" /></g>}
        {extra === 'headphones' && <g><path d="M18 26c0-9 6-15 14-15s14 6 14 15" stroke="#0f172a" strokeWidth="2.6" fill="none" /><rect x="15" y="23" width="6" height="10" rx="3" fill="#0f172a" /><rect x="43" y="23" width="6" height="10" rx="3" fill="#0f172a" /></g>}
        {extra === 'cap' && <g><path d="M19 21c1-7 6-11 13-11s12 4 13 11z" fill="#1e293b" /><path d="M43 20c5 0 9 1 11 3-4 .6-8 .3-11-1z" fill="#1e293b" /></g>}
        {extra === 'visor' && <path d="M18 20c5-3 23-3 28 0l3 4c-9-2-25-2-34 0z" fill="#064e3b" opacity="0.92" />}
      </g>
      {extra === 'clipboard' && <g transform="rotate(-8 50 50)"><rect x="43" y="42" width="13" height="17" rx="2" fill="#f8fafc" /><rect x="46.5" y="40.5" width="6" height="3.4" rx="1.2" fill="#64748b" /><path d="M45.5 48h8M45.5 51.5h8M45.5 55h5" stroke="#94a3b8" strokeWidth="1.1" /></g>}
    </svg>
  )
}
