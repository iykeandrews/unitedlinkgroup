export const birthdayEligibleStatuses = ['ACTIVE', 'ON_LEAVE'];

export function birthdayCalendar(now: Date, settings: string | null) {
  let zone = 'America/New_York';
  try {
    const config = JSON.parse(settings || '{}');
    const candidate = config.timezone || config.timeZone;
    if (candidate) { new Intl.DateTimeFormat('en', {timeZone:candidate}).format(now); zone = candidate; }
  } catch {}
  const parts = new Intl.DateTimeFormat('en-US', {timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',hourCycle:'h23'}).formatToParts(now);
  const get = (type: string) => parts.find(p => p.type === type)!.value;
  return { date:`${get('year')}-${get('month')}-${get('day')}`, year:Number(get('year')), month:Number(get('month')), day:Number(get('day')), hour:Number(get('hour')), zone };
}

export function isBirthday(dob: Date, today: ReturnType<typeof birthdayCalendar>) {
  // Birth dates are civil dates stored at UTC midnight, never shifted into the business zone.
  const leap = today.year % 4 === 0 && (today.year % 100 !== 0 || today.year % 400 === 0);
  const month = dob.getUTCMonth()+1, day = dob.getUTCDate();
  return month === today.month && (day === today.day || (month === 2 && day === 29 && !leap && today.day === 28));
}
