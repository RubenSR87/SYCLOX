export type Punch = { employeeId: string; date: string; time: string; kind: 'entrada' | 'salida' };

// Future adapters normalize authorized exports into this contract. No biometric data.
export interface AttendanceSource {
  listPunches(period: string): Promise<readonly Punch[]>;
}

export const demoEmployees = [
  { id: 'DEMO-01', name: 'Personal DEMO 01', rate: 18 },
  { id: 'DEMO-02', name: 'Personal DEMO 02', rate: 20 },
] as const;

export const demoPunches: readonly Punch[] = [
  { employeeId: 'DEMO-01', date: '2026-12-01', time: '08:00', kind: 'entrada' },
  { employeeId: 'DEMO-01', date: '2026-12-01', time: '16:00', kind: 'salida' },
  { employeeId: 'DEMO-02', date: '2026-12-01', time: '09:00', kind: 'entrada' },
  { employeeId: 'DEMO-01', date: '2026-12-02', time: '08:00', kind: 'entrada' },
  { employeeId: 'DEMO-01', date: '2026-12-02', time: '08:05', kind: 'entrada' },
  { employeeId: 'DEMO-01', date: '2026-12-02', time: '16:00', kind: 'salida' },
];

export type AttendanceReview = { entry: string; exit: string; reason: string; at: string };
export type AttendanceReviews = Record<string, AttendanceReview[]>;
const minute = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3));

export function duration(entry: string, exit: string): number | null {
  const valid = /^([01]\d|2[0-3]):[0-5]\d$/;
  return valid.test(entry) && valid.test(exit) && minute(exit) > minute(entry) ? minute(exit) - minute(entry) : null;
}

export function estimateAttendancePay(rate: string, minutes: number): number | null {
  if (!/^\d{1,5}(\.\d{1,2})?$/.test(rate)) return null;
  return Math.round(Math.round(Number(rate) * 100) * minutes / 60);
}

export function attendanceForPeriod(period: string, reviews: AttendanceReviews) {
  const days = ['2026-12-01', '2026-12-02', '2026-12-03'].filter((date) => date.startsWith(period));
  return days.flatMap((date) => demoEmployees.map((employee) => {
    const id = `${employee.id}:${date}`;
    const punches = demoPunches.filter((item) => item.date === date && item.employeeId === employee.id);
    const entries = punches.filter((item) => item.kind === 'entrada');
    const exits = punches.filter((item) => item.kind === 'salida');
    const original = { entry: entries[0]?.time ?? '', exit: exits[0]?.time ?? '' };
    const history = reviews[id] ?? [];
    const reviewed = history.at(-1);
    const duplicate = entries.length > 1 || exits.length > 1;
    const minutes = duplicate && !reviewed ? null : duration(reviewed?.entry ?? original.entry, reviewed?.exit ?? original.exit);
    const state = reviewed ? 'Validado' : duplicate ? 'Pendiente de revisión'
      : !original.entry || !original.exit ? 'Incompleto' : minutes === null ? 'Pendiente de revisión' : 'Completo';
    return { id, employee, date, original, punches, duplicate, reviewed, history, minutes, state, payable: reviewed ? minutes ?? 0 : 0 };
  }));
}
